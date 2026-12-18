package com.flowforge.config;

import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DatabaseUrlEnvironmentPostProcessorTest {

    @Test
    void parsesNeonStyleUrlWithSslAndEncodedPassword() {
        Map<String, Object> props = DatabaseUrlEnvironmentPostProcessor.parse(
                "postgresql://arif:p%40ss%3Aword@ep-cool-123.aws.neon.tech:5432/flowforge?sslmode=require");
        assertEquals("jdbc:postgresql://ep-cool-123.aws.neon.tech:5432/flowforge?sslmode=require",
                props.get("spring.datasource.url"));
        assertEquals("arif", props.get("spring.datasource.username"));
        assertEquals("p@ss:word", props.get("spring.datasource.password"));
        assertEquals("org.postgresql.Driver", props.get("spring.datasource.driver-class-name"));
    }

    @Test
    void defaultsPortAndAcceptsPostgresScheme() {
        Map<String, Object> props = DatabaseUrlEnvironmentPostProcessor.parse(
                "postgres://u:p@host.example.com/mydb");
        assertEquals("jdbc:postgresql://host.example.com:5432/mydb",
                props.get("spring.datasource.url"));
    }

    @Test
    void passesThroughJdbcUrlAndIgnoresGarbage() {
        assertEquals("jdbc:postgresql://localhost:5432/flowforge",
                DatabaseUrlEnvironmentPostProcessor
                        .parse("jdbc:postgresql://localhost:5432/flowforge")
                        .get("spring.datasource.url"));
        assertTrue(DatabaseUrlEnvironmentPostProcessor.parse("not a url").isEmpty());
        assertTrue(DatabaseUrlEnvironmentPostProcessor.parse("mysql://u:p@h/db").isEmpty());
    }
}
