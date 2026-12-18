package com.flowforge.engine;

import com.flowforge.config.LimitsProperties;
import com.flowforge.entity.EmailOutbox;
import com.flowforge.entity.HttpCallRecord;
import com.flowforge.entity.StepExecution;
import com.flowforge.repository.EmailOutboxRepository;
import com.flowforge.repository.HttpCallRecordRepository;
import org.springframework.stereotype.Component;

import java.io.InputStream;
import java.net.InetAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Executes a single node. Side effects (email, HTTP) are guarded by the step's
 * idempotency key: execution is at-least-once, effects are idempotent.
 */
@Component
public class NodeExecutor {

    public record Result(Map<String, Object> contextUpdates, Map<String, Object> output, String log) {}

    public static class NodeFailure extends RuntimeException {
        public NodeFailure(String message) { super(message); }
    }

    private final EmailOutboxRepository outbox;
    private final HttpCallRecordRepository httpRecords;
    private final LimitsProperties limits;
    private final HttpClient http;

    public NodeExecutor(EmailOutboxRepository outbox, HttpCallRecordRepository httpRecords, LimitsProperties limits) {
        this.outbox = outbox;
        this.httpRecords = httpRecords;
        this.limits = limits;
        this.http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(Math.max(1, limits.getHttpConnectTimeoutSeconds())))
                .followRedirects(HttpClient.Redirect.NEVER) // redirects handled manually with SSRF re-checks
                .build();
    }

    public Result execute(Definition.NodeDef node, StepExecution step, Map<String, Object> ctx, Long ownerId) {
        Map<String, Object> cfg = node.configOrEmpty();
        return switch (node.type()) {
            case "trigger" -> new Result(Map.of(), Map.of("triggered", true),
                    "Workflow triggered (" + cfg.getOrDefault("triggerType", "manual") + ")");
            case "log" -> {
                String message = Contexts.render(str(cfg, "message", "log"), ctx);
                yield new Result(Map.of(), Map.of("message", message), message);
            }
            case "setVariable" -> {
                String variable = str(cfg, "variable", "value");
                Object value = Contexts.renderValue(cfg.getOrDefault("value", ""), ctx);
                Map<String, Object> updates = new LinkedHashMap<>();
                updates.put(variable, value);
                yield new Result(updates, Map.of(variable, value == null ? "" : value),
                        "Set " + variable + " = " + value);
            }
            case "condition" -> condition(cfg, ctx);
            case "email" -> email(node, step, cfg, ctx, ownerId);
            case "http" -> http(node, step, cfg, ctx);
            case "summarize" -> summarize(cfg, ctx);
            case "delay" -> throw new NodeFailure("Delay nodes are handled by the scheduler");
            default -> throw new NodeFailure("Unknown node type: " + node.type());
        };
    }

    private Result condition(Map<String, Object> cfg, Map<String, Object> ctx) {
        String variable = str(cfg, "variable", "");
        String operator = str(cfg, "operator", "==");
        Object actual = Contexts.lookup(ctx, variable);
        Object expectedRaw = cfg.get("value");
        Object expected = Contexts.renderValue(expectedRaw, ctx);
        boolean result = evaluate(actual, operator, expected);
        Map<String, Object> output = new LinkedHashMap<>();
        output.put("result", result);
        output.put("variable", variable);
        output.put("actual", actual == null ? "" : actual);
        output.put("operator", operator);
        output.put("expected", expected == null ? "" : expected);
        String outVar = str(cfg, "outputVariable", "");
        Map<String, Object> updates = outVar.isBlank() ? Map.of() : Map.of(outVar, result);
        return new Result(updates, output,
                "Condition " + variable + " (" + actual + ") " + operator + " " + expected + " -> " + result);
    }

    static boolean evaluate(Object actual, String operator, Object expected) {
        return switch (operator) {
            case "exists" -> actual != null;
            case "notExists" -> actual == null;
            case "==", "equals" -> looseEquals(actual, expected);
            case "!=", "notEquals" -> !looseEquals(actual, expected);
            case "contains" -> actual != null && String.valueOf(actual).contains(String.valueOf(expected));
            case ">", "<", ">=", "<=" -> {
                Double a = toNumber(actual), b = toNumber(expected);
                if (a == null || b == null) yield false;
                yield switch (operator) {
                    case ">" -> a > b;
                    case "<" -> a < b;
                    case ">=" -> a >= b;
                    default -> a <= b;
                };
            }
            default -> false;
        };
    }

    private static boolean looseEquals(Object a, Object b) {
        if (Objects.equals(a, b)) return true;
        Double na = toNumber(a), nb = toNumber(b);
        if (na != null && nb != null) return na.equals(nb);
        return String.valueOf(a).equals(String.valueOf(b));
    }

    private static Double toNumber(Object v) {
        if (v instanceof Number n) return n.doubleValue();
        if (v == null) return null;
        try { return Double.parseDouble(String.valueOf(v).trim()); }
        catch (NumberFormatException e) { return null; }
    }

    private Result email(Definition.NodeDef node, StepExecution step, Map<String, Object> cfg, Map<String, Object> ctx, Long ownerId) {
        String to = Contexts.render(str(cfg, "to", ""), ctx);
        String subject = Contexts.render(str(cfg, "subject", "(no subject)"), ctx);
        String body = Contexts.render(str(cfg, "body", ""), ctx);
        if (to.isBlank() || !to.contains("@")) throw new NodeFailure("Email node needs a valid 'to' address");
        long recipients = to.chars().filter(c -> c == '@').count();
        if (recipients > limits.getEmailMaxRecipients() || to.length() > 254)
            throw new NodeFailure("Email recipient limit exceeded (max " + limits.getEmailMaxRecipients() + " recipient(s))");
        if (subject.length() > 200) throw new NodeFailure("Email subject too long (max 200 chars)");
        if (body.length() > 10_000) throw new NodeFailure("Email body too long (max 10000 chars)");
        if (ownerId != null) {
            java.time.Instant dayStart = java.time.LocalDate.now(java.time.ZoneOffset.UTC)
                    .atStartOfDay(java.time.ZoneOffset.UTC).toInstant();
            long sentToday = outbox.countByOwnerIdAndCreatedAtAfter(ownerId, dayStart);
            if (sentToday >= limits.getEmailQuotaPerUserPerDay())
                throw new NodeFailure("Daily email quota reached (" + limits.getEmailQuotaPerUserPerDay() + "/day)");
        }
        // Idempotent effect: unique idempotency key in the outbox table.
        Optional<EmailOutbox> existing = outbox.findByIdempotencyKey(step.getIdempotencyKey());
        if (existing.isPresent()) {
            return new Result(Map.of(), Map.of("outboxId", existing.get().getId(), "duplicatePrevented", true),
                    "Email already queued (idempotency key matched) - not sent twice");
        }
        EmailOutbox saved = outbox.save(new EmailOutbox(step.getIdempotencyKey(), step.getRunId(), node.id(), ownerId, to, subject, body));
        return new Result(Map.of(), Map.of("outboxId", saved.getId(), "to", to, "status", "QUEUED"),
                "Email queued in outbox #" + saved.getId() + " to " + to + " (wire SMTP to deliver - see README)");
    }

    private Result http(Definition.NodeDef node, StepExecution step, Map<String, Object> cfg, Map<String, Object> ctx) {
        String method = str(cfg, "method", "GET").toUpperCase();
        String url = Contexts.render(str(cfg, "url", ""), ctx);
        if (url.isBlank()) throw new NodeFailure("HTTP node needs a url");
        if (!Set.of("GET", "POST", "PUT", "PATCH", "DELETE").contains(method))
            throw new NodeFailure("Unsupported HTTP method: " + method);
        String outVar = str(cfg, "outputVariable", node.id() + "_response");
        String statusVar = str(cfg, "statusVariable", "httpStatus");

        Optional<HttpCallRecord> existing = httpRecords.findByIdempotencyKey(step.getIdempotencyKey());
        if (existing.isPresent()) {
            HttpCallRecord r = existing.get();
            Map<String, Object> updates = new LinkedHashMap<>();
            updates.put(outVar, r.getResponseBody());
            updates.put(statusVar, r.getStatusCode());
            return new Result(updates, Map.of("status", r.getStatusCode(), "duplicatePrevented", true),
                    "HTTP call already recorded (idempotency key matched) - returning stored response");
        }
        String body = Contexts.render(str(cfg, "body", ""), ctx);
        if (body.length() > 65_536) throw new NodeFailure("HTTP request body too large (max 65536 chars)");
        try {
            URI uri = URI.create(url);
            int redirects = 0;
            while (true) {
                assertUrlAllowed(uri); // SSRF guard, re-checked on every redirect hop
                HttpRequest.Builder builder = HttpRequest.newBuilder(uri)
                        .timeout(Duration.ofSeconds(Math.max(1, limits.getHttpReadTimeoutSeconds())))
                        .header("Idempotency-Key", step.getIdempotencyKey());
                if (method.equals("GET") || method.equals("DELETE") || redirects > 0) {
                    builder.method(redirects > 0 ? "GET" : method, HttpRequest.BodyPublishers.noBody());
                } else {
                    builder.header("Content-Type", str(cfg, "contentType", "application/json"));
                    builder.method(method, HttpRequest.BodyPublishers.ofString(body));
                }
                HttpResponse<InputStream> response = http.send(builder.build(), HttpResponse.BodyHandlers.ofInputStream());
                int status = response.statusCode();
                if (status >= 300 && status < 400 && response.headers().firstValue("Location").isPresent()) {
                    response.body().close();
                    if (++redirects > limits.getHttpMaxRedirects())
                        throw new NodeFailure("Too many redirects (max " + limits.getHttpMaxRedirects() + ")");
                    uri = uri.resolve(response.headers().firstValue("Location").get());
                    continue;
                }
                String responseBody;
                try (InputStream in = response.body()) {
                    byte[] bytes = in.readNBytes(limits.getHttpMaxResponseBytes() + 1);
                    if (bytes.length > limits.getHttpMaxResponseBytes())
                        throw new NodeFailure("HTTP response too large (max " + limits.getHttpMaxResponseBytes() + " bytes)");
                    responseBody = new String(bytes, java.nio.charset.StandardCharsets.UTF_8);
                }
                if (status >= 400) {
                    throw new NodeFailure("HTTP " + method + " " + url + " returned " + status);
                }
                httpRecords.save(new HttpCallRecord(step.getIdempotencyKey(), step.getRunId(), node.id(),
                        method, url, status, responseBody));
                Map<String, Object> updates = new LinkedHashMap<>();
                updates.put(outVar, responseBody);
                updates.put(statusVar, status);
                return new Result(updates, Map.of("status", status, "url", url),
                        "HTTP " + method + " " + url + " -> " + status);
            }
        } catch (NodeFailure e) {
            throw e;
        } catch (Exception e) {
            throw new NodeFailure("HTTP " + method + " " + url + " failed: " + e.getMessage());
        }
    }

    /**
     * SSRF protection: http/https only, and the host must not resolve to a
     * loopback, private, link-local (incl. cloud metadata 169.254.169.254) or
     * multicast address. Note: DNS-rebinding TOCTOU is a known residual risk;
     * a production deployment should also egress-filter at the network layer.
     * Local development can opt in with flowforge.limits.allow-private-http-targets=true.
     */
    void assertUrlAllowed(URI uri) {
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
        if (!scheme.equals("http") && !scheme.equals("https"))
            throw new NodeFailure("HTTP node only allows http/https URLs");
        String host = uri.getHost();
        if (host == null || host.isBlank()) throw new NodeFailure("HTTP node URL has no host");
        if (limits.isAllowPrivateHttpTargets()) return;
        try {
            for (InetAddress address : InetAddress.getAllByName(host)) {
                if (address.isLoopbackAddress() || address.isSiteLocalAddress()
                        || address.isLinkLocalAddress() || address.isMulticastAddress()
                        || address.isAnyLocalAddress()) {
                    throw new NodeFailure("HTTP target blocked by SSRF protection: " + host
                            + " resolves to a private/loopback/link-local address");
                }
            }
        } catch (NodeFailure e) {
            throw e;
        } catch (Exception e) {
            throw new NodeFailure("Could not resolve HTTP target host: " + host);
        }
    }

    /**
     * Local extractive summarizer (sentence scoring by word frequency).
     * This is NOT an LLM call. Set config.provider="openai-compatible" + apiKey later
     * to swap in a real model - the hook is documented in the README.
     */
    private Result summarize(Map<String, Object> cfg, Map<String, Object> ctx) {
        String inputVar = str(cfg, "inputVariable", "");
        String text = !inputVar.isBlank()
                ? String.valueOf(Contexts.lookup(ctx, inputVar) == null ? "" : Contexts.lookup(ctx, inputVar))
                : Contexts.render(str(cfg, "text", ""), ctx);
        if (text.isBlank()) throw new NodeFailure("Summarize node has no input text");
        int maxSentences = intCfg(cfg, "maxSentences", 2);
        String summary = extractiveSummary(text, maxSentences);
        String outVar = str(cfg, "outputVariable", "summary");
        return new Result(Map.of(outVar, summary),
                Map.of("summary", summary, "engine", "local-extractive (not an LLM)"),
                "Summarized " + text.length() + " chars into " + summary.length() + " chars (local extractive)");
    }

    static String extractiveSummary(String text, int maxSentences) {
        List<String> sentences = Arrays.stream(text.split("(?<=[.!?])\\s+"))
                .map(String::trim).filter(s -> !s.isEmpty()).toList();
        if (sentences.size() <= maxSentences) return String.join(" ", sentences);
        Map<String, Long> freq = Arrays.stream(text.toLowerCase().replaceAll("[^a-z0-9 ]", " ").split("\\s+"))
                .filter(w -> w.length() > 3)
                .collect(Collectors.groupingBy(w -> w, Collectors.counting()));
        record Scored(int index, String sentence, long score) {}
        return sentences.stream()
                .map(s -> new Scored(sentences.indexOf(s), s,
                        Arrays.stream(s.toLowerCase().replaceAll("[^a-z0-9 ]", " ").split("\\s+"))
                                .mapToLong(w -> freq.getOrDefault(w, 0L)).sum()))
                .sorted(Comparator.comparingLong(Scored::score).reversed())
                .limit(maxSentences)
                .sorted(Comparator.comparingInt(Scored::index))
                .map(Scored::sentence)
                .collect(Collectors.joining(" "));
    }

    static String str(Map<String, Object> cfg, String key, String fallback) {
        Object v = cfg.get(key);
        return v == null ? fallback : String.valueOf(v);
    }

    static int intCfg(Map<String, Object> cfg, String key, int fallback) {
        Object v = cfg.get(key);
        if (v instanceof Number n) return n.intValue();
        if (v == null) return fallback;
        try { return Integer.parseInt(String.valueOf(v).trim()); }
        catch (NumberFormatException e) { return fallback; }
    }
}
