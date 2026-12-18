package com.flowforge.dto;

import com.flowforge.engine.Contexts;
import com.flowforge.entity.*;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class Dtos {
    private Dtos() {}

    public record RegisterRequest(@Email @NotBlank @Size(max = 254) String email,
                                  @NotBlank @Size(min = 8, max = 72) String password,
                                  @Size(max = 80) String name) {}
    public record LoginRequest(@Email @NotBlank @Size(max = 254) String email, @NotBlank @Size(max = 72) String password) {}
    public record AuthResponse(String token, Long userId, String email, String name) {}

    public record WorkflowRequest(@NotBlank @Size(max = 120) String name, @Size(max = 500) String description, String definition) {}
    public record WorkflowResponse(Long id, String name, String description, String draftDefinition,
                                   String publishedDefinition, int version, String webhookToken,
                                   Instant createdAt, Instant updatedAt) {
        public static WorkflowResponse of(Workflow w) {
            return new WorkflowResponse(w.getId(), w.getName(), w.getDescription(), w.getDraftDefinition(),
                    w.getPublishedDefinition(), w.getVersion(), w.getWebhookToken(),
                    w.getCreatedAt(), w.getUpdatedAt());
        }
    }

    public record VersionResponse(int version, Instant createdAt) {
        public static VersionResponse of(WorkflowVersion v) {
            return new VersionResponse(v.getVersion(), v.getCreatedAt());
        }
    }

    public record RunRequest(Map<String, Object> input) {}

    public record StepResponse(Long id, String nodeId, String nodeType, String nodeName, String status,
                               int attempts, int maxAttempts, Instant wakeAt, Instant nextAttemptAt,
                               Map<String, Object> output, String log, String error,
                               Instant startedAt, Instant finishedAt) {
        public static StepResponse of(StepExecution s) {
            return new StepResponse(s.getId(), s.getNodeId(), s.getNodeType(), s.getNodeName(),
                    s.getStatus().name(), s.getAttempts(), s.getMaxAttempts(), s.getWakeAt(),
                    s.getNextAttemptAt(), Contexts.parse(s.getOutputJson()), s.getLog(), s.getError(),
                    s.getStartedAt(), s.getFinishedAt());
        }
    }

    public record RunResponse(Long id, Long workflowId, String status, String triggerType,
                              Map<String, Object> context, Map<String, Object> input, String error,
                              Instant createdAt, Instant startedAt, Instant finishedAt,
                              List<StepResponse> steps, String definition) {
        public static RunResponse of(WorkflowRun r, List<StepExecution> steps) {
            return new RunResponse(r.getId(), r.getWorkflowId(), r.getStatus().name(), r.getTriggerType(),
                    Contexts.parse(r.getContextJson()), Contexts.parse(r.getInputJson()), r.getError(),
                    r.getCreatedAt(), r.getStartedAt(), r.getFinishedAt(),
                    steps == null ? List.of() : steps.stream().map(StepResponse::of).toList(),
                    r.getDefinition());
        }
    }

    public record OutboxResponse(Long id, Long runId, String to, String subject, String body,
                                 String status, Instant createdAt) {
        public static OutboxResponse of(EmailOutbox e) {
            return new OutboxResponse(e.getId(), e.getRunId(), e.getToAddress(), e.getSubject(),
                    e.getBody(), e.getStatus(), e.getCreatedAt());
        }
    }

    public record ErrorResponse(String error) {}
}
