package com.flowforge.controller;

import com.flowforge.dto.Dtos;

import com.flowforge.config.LimitsProperties;
import com.flowforge.engine.WorkflowEngine;
import com.flowforge.entity.WorkflowRun;
import com.flowforge.repository.EmailOutboxRepository;
import com.flowforge.repository.StepExecutionRepository;
import com.flowforge.repository.WorkflowRunRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api")
public class RunController {
    private final WorkflowRunRepository runs;
    private final StepExecutionRepository steps;
    private final EmailOutboxRepository outbox;
    private final WorkflowEngine engine;
    private final LimitsProperties limits;

    public RunController(WorkflowRunRepository runs, StepExecutionRepository steps,
                         EmailOutboxRepository outbox, WorkflowEngine engine, LimitsProperties limits) {
        this.runs = runs;
        this.steps = steps;
        this.outbox = outbox;
        this.engine = engine;
        this.limits = limits;
    }

    private WorkflowRun owned(Long id, Authentication auth) {
        return runs.findByIdAndOwnerId(id, WorkflowController.userId(auth))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Run not found"));
    }

    @GetMapping("/runs")
    public List<Dtos.RunResponse> list(@RequestParam(required = false) Integer limit, Authentication auth) {
        return runs.findByOwnerIdOrderByCreatedAtDesc(WorkflowController.userId(auth)).stream()
                .limit(limits.clampPageSize(limit)).map(r -> Dtos.RunResponse.of(r, null)).toList();
    }

    @GetMapping("/runs/{id}")
    public Dtos.RunResponse get(@PathVariable Long id, Authentication auth) {
        WorkflowRun run = owned(id, auth);
        return Dtos.RunResponse.of(run, steps.findByRunIdOrderByIdAsc(id));
    }

    @PostMapping("/runs/{id}/cancel")
    public Dtos.RunResponse cancel(@PathVariable Long id, Authentication auth) {
        WorkflowRun run = engine.cancelRun(owned(id, auth));
        return Dtos.RunResponse.of(run, steps.findByRunIdOrderByIdAsc(id));
    }

    @PostMapping("/runs/{id}/retry")
    public Dtos.RunResponse retry(@PathVariable Long id, Authentication auth) {
        WorkflowRun run = engine.retryRun(owned(id, auth));
        return Dtos.RunResponse.of(run, steps.findByRunIdOrderByIdAsc(id));
    }

    /** Emails queued by email nodes (outbox pattern - see README for wiring SMTP). */
    @GetMapping("/outbox")
    public List<Dtos.OutboxResponse> outbox(@RequestParam(required = false) Integer limit, Authentication auth) {
        Long userId = WorkflowController.userId(auth);
        return outbox.findAll().stream()
                .filter(e -> e.getRunId() != null
                        && runs.findByIdAndOwnerId(e.getRunId(), userId).isPresent())
                .sorted((a, b) -> b.getCreatedAt().compareTo(a.getCreatedAt()))
                .limit(limits.clampPageSize(limit)).map(Dtos.OutboxResponse::of).toList();
    }
}
