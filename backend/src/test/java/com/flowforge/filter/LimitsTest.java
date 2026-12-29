package com.flowforge.filter;

import com.flowforge.config.LimitsProperties;
import com.flowforge.engine.Definition;
import com.flowforge.engine.NodeExecutor;
import com.flowforge.engine.WorkflowEngine;
import com.flowforge.entity.*;
import com.flowforge.repository.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Deployment principle: check platform limits before deploying. These tests prove the key ones. */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "flowforge.limits.auth-requests-per-minute=3",
        "flowforge.limits.max-nodes-per-workflow=5"
})
class LimitsTest {

    @Autowired MockMvc mockMvc;
    @Autowired LimitsProperties limits;
    @Autowired WorkflowEngine engine;
    @Autowired WorkflowRepository workflows;
    @Autowired WorkflowRunRepository runs;
    @Autowired StepExecutionRepository steps;
    @Autowired NodeExecutor nodeExecutor;

    @Test
    void authRateLimitReturns429WithRetryAfter() throws Exception {
        String body = "{\"email\":\"nobody@example.com\",\"password\":\"wrong-password\"}";
        for (int i = 0; i < 3; i++) {
            mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isUnauthorized());
        }
        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));
    }

    @Test
    void tooManyNodesRejected() {
        String nodes = IntStream.range(0, 6)
                .mapToObj(i -> i == 0
                        ? "{\"id\":\"t\",\"type\":\"trigger\",\"name\":\"T\",\"config\":{}}"
                        : "{\"id\":\"n" + i + "\",\"type\":\"log\",\"name\":\"N" + i + "\",\"config\":{}}")
                .collect(Collectors.joining(","));
        String def = "{\"nodes\":[" + nodes + "],\"edges\":[]}";
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> Definition.parse(def).validate(limits));
        assertTrue(ex.getMessage().contains("Too many nodes"));
    }

    @Test
    void retryCapRespectedInValidation() {
        String def = """
            {"nodes":[
              {"id":"t","type":"trigger","name":"T","config":{}},
              {"id":"a","type":"log","name":"A","config":{"maxAttempts":99}}
            ],"edges":[{"id":"e1","source":"t","target":"a"}]}""";
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> Definition.parse(def).validate(limits));
        assertTrue(ex.getMessage().contains("maxAttempts"));
    }

    @Test
    void delayOutOfBoundsRejected() {
        String def = """
            {"nodes":[
              {"id":"t","type":"trigger","name":"T","config":{}},
              {"id":"d","type":"delay","name":"D","config":{"seconds":99999999}}
            ],"edges":[{"id":"e1","source":"t","target":"d"}]}""";
        assertThrows(IllegalArgumentException.class, () -> Definition.parse(def).validate(limits));
    }

    @Test
    void ssrfTargetsBlocked() {
        // Loopback, cloud metadata, and non-http schemes must all be refused
        // before any connection is attempted.
        for (String url : new String[]{
                "http://localhost:8080/actuator/health",
                "http://127.0.0.1/admin",
                "http://169.254.169.254/latest/meta-data/",
                "http://10.0.0.5/internal",
                "file:///etc/passwd"}) {
            Workflow workflow = workflows.save(new Workflow(7L, "ssrf", "", "{}", UUID.randomUUID().toString()));
            String def = """
                {"nodes":[
                  {"id":"t","type":"trigger","name":"T","config":{}},
                  {"id":"h","type":"http","name":"H","config":{"method":"GET","url":"%s","maxAttempts":1}}
                ],"edges":[{"id":"e1","source":"t","target":"h"}]}""".formatted(url);
            WorkflowRun run = engine.startRun(workflow, def, Map.of(), "manual");
            long deadline = System.currentTimeMillis() + 10000;
            WorkflowRun.Status status = null;
            while (System.currentTimeMillis() < deadline) {
                status = runs.findById(run.getId()).orElseThrow().getStatus();
                if (status == WorkflowRun.Status.FAILED || status == WorkflowRun.Status.SUCCEEDED) break;
                try { Thread.sleep(100); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            }
            assertEquals(WorkflowRun.Status.FAILED, status, "SSRF target should fail: " + url);
            StepExecution step = steps.findByRunIdOrderByIdAsc(run.getId()).stream()
                    .filter(s -> s.getNodeId().equals("h")).findFirst().orElseThrow();
            assertTrue(step.getError() != null && (step.getError().contains("SSRF")
                    || step.getError().contains("only allows http")), step.getError());
        }
    }
}
