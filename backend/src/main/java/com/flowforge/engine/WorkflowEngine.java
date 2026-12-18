package com.flowforge.engine;

import com.flowforge.config.LimitsProperties;
import com.flowforge.entity.StepExecution;
import com.flowforge.entity.Workflow;
import com.flowforge.entity.WorkflowRun;
import com.flowforge.repository.StepExecutionRepository;
import com.flowforge.repository.WorkflowRunRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;

/**
 * Durable execution engine.
 *
 * Every step's state is persisted before/after execution, so a crashed or
 * restarted worker resumes from the last completed step instead of starting
 * over. Execution is at-least-once; side effects are made idempotent with
 * per-step idempotency keys (see NodeExecutor). True exactly-once delivery
 * to external systems is impossible - this is the correct, honest model.
 */
@Service
public class WorkflowEngine {
    private static final Logger log = LoggerFactory.getLogger(WorkflowEngine.class);

    private final WorkflowRunRepository runs;
    private final StepExecutionRepository steps;
    private final NodeExecutor nodeExecutor;
    private final LimitsProperties limits;
    // Bounded pools + bounded queues: no unbounded threads, ever. Run execution
    // and step execution use separate pools so a run waiting on its steps can
    // never deadlock the pool its steps need.
    private final ExecutorService runWorkers;
    private final ExecutorService stepWorkers;
    private final Set<Long> executing = ConcurrentHashMap.newKeySet();
    // DB-friendly scheduler gating: the 1s scheduler tick is in-memory only.
    // It touches the database only when a known timer is due, when something
    // marked it dirty (startup/queue-full), or on a sparse reconciliation
    // interval. This lets a scale-to-zero Postgres (e.g. Neon free tier,
    // which sleeps after 5 idle minutes and meters compute hours) actually
    // sleep between workflow events instead of being kept awake by polling.
    private final java.util.concurrent.atomic.AtomicLong nextTimerWakeMs =
            new java.util.concurrent.atomic.AtomicLong(Long.MAX_VALUE);
    private volatile boolean schedulerDirty = true;
    private volatile long lastDbPollMs = 0;
    @org.springframework.beans.factory.annotation.Value("${flowforge.scheduler-reconcile-ms:3600000}")
    private long schedulerReconcileMs;

    private void noteTimer(Instant when) {
        if (when == null) return;
        nextTimerWakeMs.accumulateAndGet(when.toEpochMilli(), Math::min);
    }

    public WorkflowEngine(WorkflowRunRepository runs, StepExecutionRepository steps,
                          NodeExecutor nodeExecutor, LimitsProperties limits) {
        this.runs = runs;
        this.steps = steps;
        this.nodeExecutor = nodeExecutor;
        this.limits = limits;
        this.runWorkers = boundedPool(limits.getWorkerThreads(), limits.getWorkerQueueCapacity(), "flowforge-run");
        this.stepWorkers = boundedPool(limits.getWorkerThreads(), limits.getWorkerQueueCapacity(), "flowforge-step");
    }

    private static ExecutorService boundedPool(int threads, int queueCapacity, String name) {
        int size = Math.max(1, threads);
        return new ThreadPoolExecutor(size, size, 60, TimeUnit.SECONDS,
                new ArrayBlockingQueue<>(Math.max(1, queueCapacity)),
                Thread.ofVirtual().name(name + "-", 0).factory(),
                new ThreadPoolExecutor.AbortPolicy());
    }

    public WorkflowRun startRun(Workflow workflow, String definitionJson, Map<String, Object> input, String triggerType) {
        Definition def = Definition.parse(definitionJson);
        def.validate(limits);
        if (def.nodes().size() > limits.getMaxStepsPerRun())
            throw new IllegalArgumentException("Workflow exceeds max steps per run (" + limits.getMaxStepsPerRun() + ")");
        long activeRuns = runs.countByOwnerIdAndStatusIn(workflow.getOwnerId(),
                List.of(WorkflowRun.Status.PENDING, WorkflowRun.Status.RUNNING, WorkflowRun.Status.WAITING));
        if (activeRuns >= limits.getMaxConcurrentRunsPerUser())
            throw new IllegalStateException("Too many concurrent runs (max "
                    + limits.getMaxConcurrentRunsPerUser() + " per user). Wait for a run to finish.");
        WorkflowRun run = new WorkflowRun(workflow.getId(), workflow.getOwnerId(), definitionJson,
                Contexts.stringify(input), triggerType);
        run.setContextJson(Contexts.stringify(input));
        run.setStatus(WorkflowRun.Status.RUNNING);
        run.setStartedAt(Instant.now());
        run = runs.save(run);
        for (Definition.NodeDef node : def.nodes()) {
            int maxAttempts = clamp(NodeExecutor.intCfg(node.configOrEmpty(), "maxAttempts",
                    (node.type().equals("http") || node.type().equals("email")) ? 3 : 1), 1, limits.getMaxRetriesCap());
            steps.save(new StepExecution(run.getId(), node.id(), node.type(), node.displayName(),
                    maxAttempts, run.getId() + ":" + node.id()));
        }
        executeAsync(run.getId());
        return run;
    }

    public void executeAsync(Long runId) {
        try {
            runWorkers.submit(() -> {
                try { execute(runId); }
                catch (Exception e) { log.error("Run {} execution error", runId, e); }
            });
        } catch (RejectedExecutionException e) {
            // Queue full: leave the run persisted as WAITING; the scheduler
            // poller will resume it when capacity frees up. Nothing is lost.
            log.warn("Worker queue full - run {} stays queued in the database", runId);
            noteTimer(Instant.now().plusSeconds(5));
            runs.findById(runId).ifPresent(run -> {
                if (!isTerminal(run.getStatus())) {
                    run.setStatus(WorkflowRun.Status.WAITING);
                    runs.save(run);
                }
            });
        }
    }

    /** Synchronous execution loop. Safe to call repeatedly - finished steps are never re-run. */
    public void execute(Long runId) {
        if (!executing.add(runId)) return; // another worker already owns this run
        try {
            for (int iteration = 0; iteration < 1000; iteration++) {
                WorkflowRun run = runs.findById(runId).orElse(null);
                if (run == null || isTerminal(run.getStatus())) return;
                if (run.getStartedAt() != null
                        && Instant.now().isAfter(run.getStartedAt().plusSeconds(limits.getRunTimeoutSeconds()))) {
                    run.setStatus(WorkflowRun.Status.FAILED);
                    run.setError("Run timed out after " + limits.getRunTimeoutSeconds() + "s (run timeout limit)");
                    run.setFinishedAt(Instant.now());
                    runs.save(run);
                    return;
                }
                Definition def = Definition.parse(run.getDefinition());
                Map<String, Definition.NodeDef> nodes = def.nodeMap();
                List<StepExecution> stepList = steps.findByRunIdOrderByIdAsc(runId);
                Map<String, StepExecution> byNode = new HashMap<>();
                stepList.forEach(s -> byNode.put(s.getNodeId(), s));

                // Work out which pending nodes are ready, and which are on a dead branch.
                List<StepExecution> ready = new ArrayList<>();
                boolean skippedAny = false;
                for (StepExecution step : stepList) {
                    if (step.getStatus() != StepExecution.Status.PENDING) continue;
                    List<Definition.EdgeDef> incoming = def.incoming(step.getNodeId());
                    if (incoming.isEmpty()) { ready.add(step); continue; }
                    boolean waiting = false, satisfied = false;
                    for (Definition.EdgeDef edge : incoming) {
                        StepExecution pred = byNode.get(edge.source());
                        switch (pred.getStatus()) {
                            case PENDING, RUNNING, WAITING, RETRY_WAIT -> waiting = true;
                            case SUCCEEDED -> { if (edgeActive(edge, pred)) satisfied = true; }
                            case SKIPPED, FAILED, CANCELLED -> { /* dead incoming edge */ }
                        }
                    }
                    if (waiting) continue;
                    if (satisfied) ready.add(step);
                    else {
                        step.setStatus(StepExecution.Status.SKIPPED);
                        step.setLog("Skipped - upstream branch not taken");
                        step.setFinishedAt(Instant.now());
                        steps.save(step);
                        skippedAny = true;
                    }
                }
                if (skippedAny) continue;

                if (ready.isEmpty()) {
                    settleRun(run, stepList);
                    return;
                }

                // Run the ready batch in parallel (virtual threads), then merge context updates.
                Map<String, Object> context = Contexts.parse(run.getContextJson());
                List<Future<NodeExecutor.Result>> futures = new ArrayList<>();
                List<StepExecution> batch = new ArrayList<>();
                for (StepExecution step : ready) {
                    Map<String, Object> snapshot = new LinkedHashMap<>(context);
                    Long ownerId = run.getOwnerId();
                    try {
                        futures.add(stepWorkers.submit(
                                () -> executeStep(nodes.get(step.getNodeId()), step.getId(), snapshot, ownerId)));
                        batch.add(step);
                    } catch (RejectedExecutionException e) {
                        log.warn("Step queue full - step {} of run {} will be retried by the scheduler",
                                step.getNodeId(), runId);
                    }
                }
                for (int i = 0; i < futures.size(); i++) {
                    try {
                        NodeExecutor.Result result = futures.get(i)
                                .get(Math.max(1, limits.getStepTimeoutSeconds()), TimeUnit.SECONDS);
                        if (result != null) context.putAll(result.contextUpdates());
                    } catch (TimeoutException e) {
                        futures.get(i).cancel(true);
                        failStep(batch.get(i).getId(),
                                "Step timed out after " + limits.getStepTimeoutSeconds() + "s (step timeout limit)");
                    } catch (Exception e) {
                        log.warn("Step future failed in run {}", runId, e);
                    }
                }
                WorkflowRun fresh = runs.findById(runId).orElseThrow();
                if (fresh.getStatus() == WorkflowRun.Status.CANCELLED) return;
                fresh.setContextJson(Contexts.stringify(context));
                fresh.setStatus(WorkflowRun.Status.RUNNING);
                runs.save(fresh);
            }
        } finally {
            executing.remove(runId);
        }
    }

    private void settleRun(WorkflowRun run, List<StepExecution> stepList) {
        boolean anyFailed = stepList.stream().anyMatch(s -> s.getStatus() == StepExecution.Status.FAILED);
        boolean anyActive = stepList.stream().anyMatch(s -> switch (s.getStatus()) {
            case PENDING, RUNNING, WAITING, RETRY_WAIT -> true;
            default -> false;
        });
        if (anyFailed && !hasReadyWork(stepList)) {
            run.setStatus(WorkflowRun.Status.FAILED);
            run.setFinishedAt(Instant.now());
            stepList.stream().filter(s -> s.getStatus() == StepExecution.Status.FAILED).findFirst()
                    .ifPresent(s -> run.setError("Node '" + s.getNodeName() + "' failed: " + s.getError()));
        } else if (!anyActive) {
            run.setStatus(WorkflowRun.Status.SUCCEEDED);
            run.setFinishedAt(Instant.now());
            run.setError(null);
        } else {
            // Delayed or retry-waiting steps remain; the scheduler will resume this run.
            run.setStatus(WorkflowRun.Status.WAITING);
            stepList.forEach(s -> {
                if (s.getStatus() == StepExecution.Status.WAITING) noteTimer(s.getWakeAt());
                if (s.getStatus() == StepExecution.Status.RETRY_WAIT) noteTimer(s.getNextAttemptAt());
            });
        }
        runs.save(run);
    }

    private boolean hasReadyWork(List<StepExecution> stepList) {
        // If something is still waiting on a timer/retry we keep the run alive;
        // a hard failure with nothing else in flight fails the run.
        return stepList.stream().anyMatch(s ->
                s.getStatus() == StepExecution.Status.WAITING
                        || s.getStatus() == StepExecution.Status.RETRY_WAIT
                        || s.getStatus() == StepExecution.Status.RUNNING);
    }

    private boolean edgeActive(Definition.EdgeDef edge, StepExecution predecessor) {
        if (!predecessor.getNodeType().equals("condition")) return true;
        String branch = edge.branch();
        if (branch == null || branch.isBlank()) return true;
        Map<String, Object> output = Contexts.parse(predecessor.getOutputJson());
        boolean result = Boolean.TRUE.equals(output.get("result"));
        return branch.equalsIgnoreCase(String.valueOf(result));
    }

    private NodeExecutor.Result executeStep(Definition.NodeDef node, Long stepId, Map<String, Object> context, Long ownerId) {
        StepExecution step = steps.findById(stepId).orElseThrow();
        if (step.getStatus() == StepExecution.Status.SUCCEEDED) return null; // never re-run finished steps
        step.setStatus(StepExecution.Status.RUNNING);
        step.setAttempts(step.getAttempts() + 1);
        step.setStartedAt(Instant.now());
        step.setError(null);
        steps.save(step);
        try {
            if (node.type().equals("delay")) {
                long seconds = NodeExecutor.intCfg(node.configOrEmpty(), "seconds", 5);
                if (seconds < limits.getDelayMinSeconds() || seconds > limits.getDelayMaxSeconds())
                    throw new NodeExecutor.NodeFailure("Delay seconds out of bounds ("
                            + limits.getDelayMinSeconds() + "-" + limits.getDelayMaxSeconds() + ")");
                if (seconds == 0) {
                    return succeed(step, new NodeExecutor.Result(Map.of(), Map.of("waitedSeconds", 0), "Delay 0s - continuing"));
                }
                // Persist the wake-up time; the scheduler resumes this step after restart too.
                step.setStatus(StepExecution.Status.WAITING);
                step.setWakeAt(Instant.now().plusSeconds(seconds));
                step.setLog("Waiting " + seconds + "s until " + step.getWakeAt());
                steps.save(step);
                noteTimer(step.getWakeAt());
                return null;
            }
            // Deterministic failure injection for demos/tests of the retry path.
            int failFirst = NodeExecutor.intCfg(node.configOrEmpty(), "failFirstAttempts", 0);
            if (step.getAttempts() <= failFirst) {
                throw new NodeExecutor.NodeFailure("Simulated failure (failFirstAttempts=" + failFirst
                        + ", attempt " + step.getAttempts() + ")");
            }
            NodeExecutor.Result result = nodeExecutor.execute(node, step, context, ownerId);
            return succeed(step, result);
        } catch (Exception e) {
            String message = e.getMessage() == null ? e.toString() : e.getMessage();
            step.setError(message);
            if (step.getAttempts() < step.getMaxAttempts()) {
                long baseMs = Math.max(50, NodeExecutor.intCfg(node.configOrEmpty(), "retryBackoffMs", 1000));
                long exponential = baseMs * (1L << Math.min(20, step.getAttempts() - 1));
                long jitterMs = ThreadLocalRandom.current().nextLong(0, 251);
                long backoffMs = Math.min(limits.getRetryBackoffMaxMs(), exponential) + jitterMs; // capped + jitter
                step.setStatus(StepExecution.Status.RETRY_WAIT);
                step.setNextAttemptAt(Instant.now().plusMillis(backoffMs));
                step.setLog("Attempt " + step.getAttempts() + " failed: " + message
                        + " - retrying in " + backoffMs + "ms");
                noteTimer(step.getNextAttemptAt());
            } else {
                step.setStatus(StepExecution.Status.FAILED);
                step.setFinishedAt(Instant.now());
                step.setLog("Failed after " + step.getAttempts() + " attempt(s): " + message);
            }
            steps.save(step);
            return null;
        }
    }

    private void failStep(Long stepId, String message) {
        steps.findById(stepId).ifPresent(step -> {
            if (step.getStatus() == StepExecution.Status.RUNNING) {
                step.setStatus(step.getAttempts() < step.getMaxAttempts()
                        ? StepExecution.Status.RETRY_WAIT : StepExecution.Status.FAILED);
                if (step.getStatus() == StepExecution.Status.RETRY_WAIT) {
                    step.setNextAttemptAt(Instant.now().plusMillis(1000));
                    noteTimer(step.getNextAttemptAt());
                }
                step.setError(message);
                step.setLog(message);
                steps.save(step);
            }
        });
    }

    private NodeExecutor.Result succeed(StepExecution step, NodeExecutor.Result result) {
        step.setStatus(StepExecution.Status.SUCCEEDED);
        step.setOutputJson(Contexts.stringify(result.output()));
        step.setLog(result.log());
        step.setFinishedAt(Instant.now());
        step.setWakeAt(null);
        step.setNextAttemptAt(null);
        steps.save(step);
        return result;
    }

    public WorkflowRun cancelRun(WorkflowRun run) {
        if (isTerminal(run.getStatus())) return run;
        run.setStatus(WorkflowRun.Status.CANCELLED);
        run.setFinishedAt(Instant.now());
        runs.save(run);
        for (StepExecution step : steps.findByRunIdOrderByIdAsc(run.getId())) {
            switch (step.getStatus()) {
                case PENDING, WAITING, RETRY_WAIT -> {
                    step.setStatus(StepExecution.Status.CANCELLED);
                    step.setFinishedAt(Instant.now());
                    steps.save(step);
                }
                default -> { }
            }
        }
        return run;
    }

    /** Resets failed/skipped/cancelled steps and resumes. Succeeded steps stay done (idempotent). */
    public WorkflowRun retryRun(WorkflowRun run) {
        for (StepExecution step : steps.findByRunIdOrderByIdAsc(run.getId())) {
            switch (step.getStatus()) {
                case FAILED, SKIPPED, CANCELLED, RETRY_WAIT, WAITING -> {
                    step.setStatus(StepExecution.Status.PENDING);
                    step.setAttempts(0);
                    step.setError(null);
                    step.setWakeAt(null);
                    step.setNextAttemptAt(null);
                    step.setFinishedAt(null);
                    steps.save(step);
                }
                default -> { }
            }
        }
        run.setStatus(WorkflowRun.Status.RUNNING);
        run.setError(null);
        run.setFinishedAt(null);
        runs.save(run);
        executeAsync(run.getId());
        return run;
    }

    /**
     * Scheduler poller: resumes due delays and retries from the database.
     * This is what makes delays/retries survive a process restart - the
     * wake-up times live in Postgres/H2, not in memory. (A single poller is
     * fine for the MVP; see README for the multi-worker locking roadmap.)
     */
    @Scheduled(fixedDelayString = "${flowforge.scheduler-poll-ms:1000}")
    public void pollDueSteps() {
        long nowMs = System.currentTimeMillis();
        boolean timerDue = nowMs >= nextTimerWakeMs.get();
        boolean reconcileDue = nowMs - lastDbPollMs >= Math.max(1000, schedulerReconcileMs);
        if (!schedulerDirty && !timerDue && !reconcileDue) {
            return; // in-memory tick only - database stays asleep
        }
        schedulerDirty = false;
        lastDbPollMs = nowMs;
        nextTimerWakeMs.set(Long.MAX_VALUE);
        Instant now = Instant.now();
        Set<Long> toResume = new HashSet<>();
        for (StepExecution step : steps.findByStatusAndWakeAtLessThanEqual(StepExecution.Status.WAITING, now)) {
            step.setStatus(StepExecution.Status.SUCCEEDED);
            step.setOutputJson(Contexts.stringify(Map.of("waited", true)));
            step.setLog("Delay finished - resuming workflow");
            step.setFinishedAt(now);
            step.setWakeAt(null);
            steps.save(step);
            toResume.add(step.getRunId());
        }
        for (StepExecution step : steps.findByStatusAndNextAttemptAtLessThanEqual(StepExecution.Status.RETRY_WAIT, now)) {
            step.setStatus(StepExecution.Status.PENDING);
            step.setNextAttemptAt(null);
            steps.save(step);
            toResume.add(step.getRunId());
        }
        // Resume runs left WAITING by a full worker queue, and sweep run timeouts.
        for (WorkflowRun run : runs.findByStatusIn(List.of(WorkflowRun.Status.WAITING))) {
            boolean hasPending = steps.findByRunIdOrderByIdAsc(run.getId()).stream()
                    .anyMatch(s -> s.getStatus() == StepExecution.Status.PENDING);
            if (hasPending) toResume.add(run.getId());
        }
        toResume.forEach(runId -> runs.findById(runId).ifPresent(run -> {
            if (!isTerminal(run.getStatus())) executeAsync(runId);
        }));
        steps.findFirstByStatusAndWakeAtIsNotNullOrderByWakeAtAsc(StepExecution.Status.WAITING)
                .ifPresent(s -> noteTimer(s.getWakeAt()));
        steps.findFirstByStatusAndNextAttemptAtIsNotNullOrderByNextAttemptAtAsc(StepExecution.Status.RETRY_WAIT)
                .ifPresent(s -> noteTimer(s.getNextAttemptAt()));
        cleanupOldRuns();
    }

    private volatile long lastCleanupMs = 0;

    /** Optional retention: deletes terminal runs older than the configured window (0 = keep forever). */
    private void cleanupOldRuns() {
        if (limits.getRunRetentionDays() <= 0) return;
        long now = System.currentTimeMillis();
        if (now - lastCleanupMs < 3_600_000) return; // at most hourly
        lastCleanupMs = now;
        Instant cutoff = Instant.now().minusSeconds(limits.getRunRetentionDays() * 86_400L);
        List<WorkflowRun> old = runs.findByStatusInAndFinishedAtBefore(
                List.of(WorkflowRun.Status.SUCCEEDED, WorkflowRun.Status.FAILED, WorkflowRun.Status.CANCELLED), cutoff);
        for (WorkflowRun run : old) {
            steps.deleteAll(steps.findByRunIdOrderByIdAsc(run.getId()));
            runs.delete(run);
        }
        if (!old.isEmpty()) log.info("Retention cleanup deleted {} old run(s)", old.size());
    }

    /** Crash recovery: steps left RUNNING by a dead process go back to PENDING and resume. */
    @EventListener(ApplicationReadyEvent.class)
    public void recoverStaleSteps() {
        schedulerDirty = true;
        List<StepExecution> stale = steps.findByStatus(StepExecution.Status.RUNNING);
        Set<Long> toResume = new HashSet<>();
        for (StepExecution step : stale) {
            step.setStatus(StepExecution.Status.PENDING);
            step.setLog("Recovered after restart - resuming from this step");
            steps.save(step);
            toResume.add(step.getRunId());
        }
        // Also resume runs that were mid-flight when the process stopped.
        runs.findByStatusIn(List.of(WorkflowRun.Status.RUNNING, WorkflowRun.Status.WAITING))
                .forEach(run -> toResume.add(run.getId()));
        if (!toResume.isEmpty()) log.info("Recovering {} in-flight run(s) after startup", toResume.size());
        toResume.forEach(this::executeAsync);
    }

    static boolean isTerminal(WorkflowRun.Status status) {
        return status == WorkflowRun.Status.SUCCEEDED
                || status == WorkflowRun.Status.FAILED
                || status == WorkflowRun.Status.CANCELLED;
    }

    private static int clamp(int v, int min, int max) {
        return Math.max(min, Math.min(max, v));
    }
}
