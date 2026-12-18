package com.flowforge.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;

/** Minimal HS256 JWT issuer/verifier (no extra dependency). */
@Service
public class JwtService {
    private final byte[] secret;
    private final long expiryHours;
    private final ObjectMapper mapper = new ObjectMapper();

    public JwtService(@Value("${flowforge.jwt-secret}") String secret,
                      @Value("${flowforge.jwt-expiry-hours:24}") long expiryHours,
                      Environment environment) {
        boolean prod = java.util.Arrays.asList(environment.getActiveProfiles()).contains("prod");
        // Fail fast in prod: never run with the dev default secret or a weak one.
        if (prod && (secret == null || secret.length() < 32
                || secret.contains("dev-only-secret") || secret.contains("change-me"))) {
            throw new IllegalStateException(
                    "JWT_SECRET must be set to a strong random value (>=32 chars) in the prod profile");
        }
        if (expiryHours < 1 || expiryHours > 72) {
            throw new IllegalStateException("flowforge.jwt-expiry-hours must be between 1 and 72");
        }
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
        this.expiryHours = expiryHours;
    }

    public String issue(Long userId, String email) {
        try {
            String header = b64(mapper.writeValueAsBytes(Map.of("alg", "HS256", "typ", "JWT")));
            long exp = Instant.now().plusSeconds(expiryHours * 3600).getEpochSecond();
            String payload = b64(mapper.writeValueAsBytes(Map.of(
                    "sub", String.valueOf(userId), "email", email, "exp", exp)));
            String unsigned = header + "." + payload;
            return unsigned + "." + b64(sign(unsigned));
        } catch (Exception e) {
            throw new IllegalStateException("Could not issue token", e);
        }
    }

    /** Returns the user id if the token is valid and unexpired, otherwise null. */
    public Long verify(String token) {
        try {
            String[] parts = token.split("\\.");
            if (parts.length != 3) return null;
            String expected = b64(sign(parts[0] + "." + parts[1]));
            if (!constantTimeEquals(expected, parts[2])) return null;
            Map<?, ?> claims = mapper.readValue(Base64.getUrlDecoder().decode(parts[1]), Map.class);
            long exp = ((Number) claims.get("exp")).longValue();
            if (Instant.now().getEpochSecond() > exp) return null;
            return Long.parseLong(String.valueOf(claims.get("sub")));
        } catch (Exception e) {
            return null;
        }
    }

    private byte[] sign(String data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret, "HmacSHA256"));
        return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
    }

    private static String b64(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static boolean constantTimeEquals(String a, String b) {
        if (a.length() != b.length()) return false;
        int diff = 0;
        for (int i = 0; i < a.length(); i++) diff |= a.charAt(i) ^ b.charAt(i);
        return diff == 0;
    }
}
