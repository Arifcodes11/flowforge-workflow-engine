package com.flowforge.filter;

import com.flowforge.config.LimitsProperties;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Rate limiting (in-memory token bucket) + request payload cap.
 *
 * MVP scope: buckets live in this JVM, so limits are per-instance. Running
 * more than one backend instance needs a shared store (Redis) - phase 2,
 * documented in the README. Identity is the bearer token hash when present,
 * otherwise the client IP. Note: behind a proxy, configure trusted
 * X-Forwarded-For handling before relying on IP identity.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class LimitsFilter extends OncePerRequestFilter {

    private final LimitsProperties limits;
    private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();

    public LimitsFilter(LimitsProperties limits) {
        this.limits = limits;
    }

    private static class Bucket {
        double tokens;
        long lastRefillMs;
        Bucket(double tokens, long now) { this.tokens = tokens; this.lastRefillMs = now; }
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        // Payload cap (Content-Length; chunked bodies are additionally capped by
        // workflow-JSON and field-size validation in the controllers).
        long contentLength = req.getContentLengthLong();
        if (contentLength > limits.getMaxRequestBytes()) {
            reject(res, 413, "Request body too large (max " + limits.getMaxRequestBytes() + " bytes)", 0);
            return;
        }

        String path = req.getRequestURI();
        String category;
        int perMinute;
        if (path.startsWith("/api/auth/")) {
            category = "auth";
            perMinute = limits.getAuthRequestsPerMinute();
        } else if (path.startsWith("/api/webhooks/")) {
            category = "webhook";
            perMinute = limits.getWebhookRequestsPerMinute();
        } else if (path.matches("/api/workflows/\\d+/run") || path.matches("/api/runs/\\d+/retry")) {
            category = "run-start";
            perMinute = limits.getRunStartRequestsPerMinute();
        } else if (path.startsWith("/api/")) {
            category = "general";
            perMinute = limits.getGeneralRequestsPerMinute();
        } else {
            chain.doFilter(req, res);
            return;
        }

        String identity = identity(req, category);
        long retryAfter = tryConsume(category + ":" + identity, perMinute);
        if (retryAfter > 0) {
            reject(res, 429, "Rate limit exceeded for " + category + " (max " + perMinute + "/min). Slow down.", retryAfter);
            return;
        }
        chain.doFilter(req, res);
    }

    private String identity(HttpServletRequest req, String category) {
        // Auth endpoints are limited per IP (no token yet); others per user token when present.
        String auth = req.getHeader("Authorization");
        if (!category.equals("auth") && auth != null && auth.startsWith("Bearer ")) {
            return "token-" + Integer.toHexString(auth.hashCode());
        }
        return "ip-" + req.getRemoteAddr();
    }

    /** Returns 0 if allowed, otherwise seconds to wait (Retry-After). */
    private long tryConsume(String key, int perMinute) {
        if (perMinute <= 0) return 0;
        long now = System.currentTimeMillis();
        Bucket bucket = buckets.computeIfAbsent(key, k -> new Bucket(perMinute, now));
        synchronized (bucket) {
            double refillPerMs = perMinute / 60_000.0;
            bucket.tokens = Math.min(perMinute, bucket.tokens + (now - bucket.lastRefillMs) * refillPerMs);
            bucket.lastRefillMs = now;
            if (bucket.tokens >= 1) {
                bucket.tokens -= 1;
                return 0;
            }
            double deficit = 1 - bucket.tokens;
            return Math.max(1, (long) Math.ceil(deficit / refillPerMs / 1000.0));
        }
    }

    private void reject(HttpServletResponse res, int status, String message, long retryAfterSeconds) throws IOException {
        res.setStatus(status);
        res.setContentType("application/json");
        if (retryAfterSeconds > 0) res.setHeader("Retry-After", String.valueOf(retryAfterSeconds));
        res.getWriter().write("{\"error\":\"" + message.replace("\"", "'") + "\"}");
    }
}
