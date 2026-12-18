package com.flowforge.config;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * Lets the app accept the DATABASE_URL connection-string format that hosted
 * Postgres providers (Neon, Supabase, Render, Railway) hand out, e.g.
 *   postgresql://user:password@host:5432/dbname?sslmode=require
 * Spring/JDBC needs a jdbc: URL plus separate credentials, so we translate.
 *
 * Precedence: an explicit DB_URL or SPRING_DATASOURCE_URL always wins;
 * DATABASE_URL is only used when neither is set.
 */
public class DatabaseUrlEnvironmentPostProcessor implements EnvironmentPostProcessor {

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        if (environment.getProperty("DB_URL") != null
                || environment.getProperty("SPRING_DATASOURCE_URL") != null) {
            return;
        }
        String databaseUrl = environment.getProperty("DATABASE_URL");
        if (databaseUrl == null || databaseUrl.isBlank()) {
            return;
        }
        Map<String, Object> props = parse(databaseUrl.trim());
        if (!props.isEmpty()) {
            environment.getPropertySources()
                    .addFirst(new MapPropertySource("databaseUrl", props));
        }
    }

    /** Visible for tests. Returns spring.datasource.* properties, or empty if unusable. */
    static Map<String, Object> parse(String databaseUrl) {
        Map<String, Object> props = new HashMap<>();
        if (databaseUrl.startsWith("jdbc:")) {
            props.put("spring.datasource.url", databaseUrl);
            return props;
        }
        URI uri;
        try {
            uri = URI.create(databaseUrl);
        } catch (IllegalArgumentException e) {
            return props;
        }
        String scheme = uri.getScheme();
        if (!"postgres".equals(scheme) && !"postgresql".equals(scheme)) {
            return props;
        }
        int port = uri.getPort() == -1 ? 5432 : uri.getPort();
        StringBuilder jdbc = new StringBuilder("jdbc:postgresql://")
                .append(uri.getHost()).append(':').append(port).append(uri.getPath());
        if (uri.getQuery() != null && !uri.getQuery().isBlank()) {
            jdbc.append('?').append(uri.getQuery());
        }
        props.put("spring.datasource.url", jdbc.toString());
        props.put("spring.datasource.driver-class-name", "org.postgresql.Driver");
        String userInfo = uri.getUserInfo();
        if (userInfo != null && !userInfo.isBlank()) {
            int colon = userInfo.indexOf(':');
            if (colon >= 0) {
                props.put("spring.datasource.username", decode(userInfo.substring(0, colon)));
                props.put("spring.datasource.password", decode(userInfo.substring(colon + 1)));
            } else {
                props.put("spring.datasource.username", decode(userInfo));
            }
        }
        return props;
    }

    private static String decode(String s) {
        return URLDecoder.decode(s, StandardCharsets.UTF_8);
    }
}
