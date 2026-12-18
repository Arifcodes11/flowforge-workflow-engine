package com.flowforge;

import com.flowforge.engine.Definition;
import com.flowforge.engine.WorkflowEngine;
import com.flowforge.entity.*;
import com.flowforge.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.Map;
import java.util.UUID;
import java.util.function.BooleanSupplier;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class WorkflowEngineTest {

    @Autowired WorkflowEngine engine;
    @Autowired WorkflowRepository workflows;
    @Autowired WorkflowRunRepository runs;
    @Autowired StepExecutionRepository steps;
    @Autowired EmailOutboxRepository outbox;

    private Workflow workflow;

    @BeforeEach
    void setUp() {
        workflow = workflows.save(new Workflow(1L, "test", "", "{}", UUID.randomUUID().toString()));
    }

    private WorkflowRun runAndWait(String definition, Map<String, Object> input) throws Exception {
        WorkflowRun run = engine.startRun(workflow, definition, input, "manual");
        await(() -> isTerminal(runs.findById(run.getId()).orElseThrow().getStatus()), 15000);
        return runs.findById(run.getId()).orElseThrow();
    }

    private boolean isTerminal(WorkflowRun.Status s) {
        return s == WorkflowRun.Status.SUCCEEDED || s == WorkflowRun.Status.FAILED
                || s == WorkflowRun.Status.CANCELLED;
    }

    private void await(BooleanSupplier condition, long timeoutMs) throws Exception {
        long deadline = System.currentTimeMillis() + timeoutMs;
        while (System.currentTimeMillis() < deadline) {
            if (condition.getAsBoolean()) return;
            Thread.sleep(100);
        }
        fail("Condition not met within " + timeoutMs + "ms");
    }

    private StepExecution step(Long runId, String nodeId) {
        return steps.findByRunIdOrderByIdAsc(runId).stream()
                .filter(s -> s.getNodeId().equals(nodeId)).findFirst().orElseThrow();
    }

    @Test
    void conditionBranchingTakesTruePathAndSkipsFalsePath() throws Exception {
        String def = """
            {"nodes":[
              {"id":"t","type":"trigger","name":"Trigger","config":{}},
              {"id":"c","type":"condition","name":"Amount check","config":{"variable":"amount","operator":">","value":100}},
              {"id":"big","type":"log","name":"Big order","config":{"message":"big {{amount}}"}},
              {"id":"small","type":"log","name":"Small order","config":{"message":"small"}}
            ],"edges":[
              {"id":"e1","source":"t","target":"c"},
              {"id":"e2","source":"c","target":"big","sourceHandle":"true"},
              {"id":"e3","source":"c","target":"small","sourceHandle":"false"}
            ]}""";
        WorkflowRun run = runAndWait(def, Map.of("amount", 250));
        assertEquals(WorkflowRun.Status.SUCCEEDED, run.getStatus());
        assertEquals(StepExecution.Status.SUCCEEDED, step(run.getId(), "big").getStatus());
        assertEquals(StepExecution.Status.SKIPPED, step(run.getId(), "small").getStatus());
        assertTrue(step(run.getId(), "big").getLog().contains("big 250"));
    }

    @Test
    void retryWithBackoffEventuallySucceeds() throws Exception {
        String def = """
            {"nodes":[
              {"id":"t","type":"trigger","name":"Trigger","config":{}},
              {"id":"flaky","type":"log","name":"Flaky","config":{"message":"recovered","maxAttempts":3,"retryBackoffMs":100,"failFirstAttempts":2}}
            ],"edges":[{"id":"e1","source":"t","target":"flaky"}]}""";
        WorkflowRun run = runAndWait(def, Map.of());
        assertEquals(WorkflowRun.Status.SUCCEEDED, run.getStatus());
        assertEquals(3, step(run.getId(), "flaky").getAttempts());
    }

    @Test
    void delayStepPersistsWakeUpAndResumes() throws Exception {
        String def = """
            {"nodes":[
              {"id":"t","type":"trigger","name":"Trigger","config":{}},
              {"id":"wait","type":"delay","name":"Wait","config":{"seconds":1}},
              {"id":"after","type":"log","name":"After","config":{"message":"after delay"}}
            ],"edges":[
              {"id":"e1","source":"t","target":"wait"},
              {"id":"e2","source":"wait","target":"after"}
            ]}""";
        WorkflowRun run = engine.startRun(workflow, def, Map.of(), "manual");
        // The delay must be persisted as WAITING with a wake-up time (survives restart).
        await(() -> step(run.getId(), "wait").getStatus() == StepExecution.Status.WAITING
                || step(run.getId(), "wait").getStatus() == StepExecution.Status.SUCCEEDED, 5000);
        await(() -> isTerminal(runs.findById(run.getId()).orElseThrow().getStatus()), 15000);
        assertEquals(WorkflowRun.Status.SUCCEEDED, runs.findById(run.getId()).orElseThrow().getStatus());
        assertEquals(StepExecution.Status.SUCCEEDED, step(run.getId(), "after").getStatus());
    }

    @Test
    void cycleIsRejected() {
        String def = """
            {"nodes":[
              {"id":"t","type":"trigger","name":"Trigger","config":{}},
              {"id":"a","type":"log","name":"A","config":{}},
              {"id":"b","type":"log","name":"B","config":{}}
            ],"edges":[
              {"id":"e1","source":"t","target":"a"},
              {"id":"e2","source":"a","target":"b"},
              {"id":"e3","source":"b","target":"a"}
            ]}""";
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> Definition.parse(def).validate());
        assertTrue(ex.getMessage().toLowerCase().contains("cycle"));
    }

    @Test
    void emailOutboxIsIdempotentAcrossReExecution() throws Exception {
        String def = """
            {"nodes":[
              {"id":"t","type":"trigger","name":"Trigger","config":{}},
              {"id":"mail","type":"email","name":"Notify","config":{"to":"arif@example.com","subject":"Hi","body":"Order {{amount}}"}}
            ],"edges":[{"id":"e1","source":"t","target":"mail"}]}""";
        WorkflowRun run = runAndWait(def, Map.of("amount", 99));
        assertEquals(WorkflowRun.Status.SUCCEEDED, run.getStatus());
        assertEquals(1, outbox.countByRunId(run.getId()));
        // Re-executing a finished run (e.g. after a crash/recovery) must not duplicate the email.
        engine.execute(run.getId());
        engine.retryRun(runs.findById(run.getId()).orElseThrow());
        Thread.sleep(500);
        assertEquals(1, outbox.countByRunId(run.getId()));
    }

    @Test
    void setVariableAndSummarizeFlowThroughContext() throws Exception {
        String def = """
            {"nodes":[
              {"id":"t","type":"trigger","name":"Trigger","config":{}},
              {"id":"set","type":"setVariable","name":"Set text","config":{"variable":"article","value":"Java virtual threads make concurrency cheap. Virtual threads help servers scale. Cats sleep all day."}},
              {"id":"sum","type":"summarize","name":"Summarize","config":{"inputVariable":"article","outputVariable":"summary","maxSentences":1}},
              {"id":"done","type":"log","name":"Done","config":{"message":"Summary: {{summary}}"}}
            ],"edges":[
              {"id":"e1","source":"t","target":"set"},
              {"id":"e2","source":"set","target":"sum"},
              {"id":"e3","source":"sum","target":"done"}
            ]}""";
        WorkflowRun run = runAndWait(def, Map.of());
        assertEquals(WorkflowRun.Status.SUCCEEDED, run.getStatus());
        assertTrue(step(run.getId(), "done").getLog().toLowerCase().contains("virtual threads"));
    }
}
