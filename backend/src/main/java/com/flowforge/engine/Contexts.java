package com.flowforge.engine;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Helpers for the run context (a JSON object of variables flowing between nodes). */
public final class Contexts {
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final Pattern TEMPLATE = Pattern.compile("\\{\\{\\s*([\\w.]+)\\s*}}");

    private Contexts() {}

    public static Map<String, Object> parse(String json) {
        if (json == null || json.isBlank()) return new LinkedHashMap<>();
        try {
            Map<String, Object> map = MAPPER.readValue(json, new TypeReference<>() {});
            return map == null ? new LinkedHashMap<>() : new LinkedHashMap<>(map);
        } catch (Exception e) {
            return new LinkedHashMap<>();
        }
    }

    public static String stringify(Object value) {
        try {
            return MAPPER.writeValueAsString(value == null ? Map.of() : value);
        } catch (Exception e) {
            return "{}";
        }
    }

    /** Dotted-path lookup, e.g. lookup(ctx, "order.total"). */
    public static Object lookup(Map<String, Object> ctx, String path) {
        if (path == null) return null;
        Object cur = ctx;
        for (String part : path.split("\\.")) {
            if (cur instanceof Map<?, ?> map) cur = map.get(part);
            else return null;
            if (cur == null) return null;
        }
        return cur;
    }

    /** Replaces {{variable}} placeholders with context values. */
    public static String render(String template, Map<String, Object> ctx) {
        if (template == null) return "";
        Matcher m = TEMPLATE.matcher(template);
        StringBuilder sb = new StringBuilder();
        while (m.find()) {
            Object value = lookup(ctx, m.group(1));
            m.appendReplacement(sb, Matcher.quoteReplacement(value == null ? "" : String.valueOf(value)));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    /** If the whole string is one {{variable}}, returns the raw value (keeps numbers/objects typed). */
    public static Object renderValue(Object raw, Map<String, Object> ctx) {
        if (raw instanceof String s) {
            Matcher m = TEMPLATE.matcher(s.trim());
            if (m.matches()) return lookup(ctx, m.group(1));
            return render(s, ctx);
        }
        return raw;
    }
}
