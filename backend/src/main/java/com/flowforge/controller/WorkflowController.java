package com.flowforge.controller;

import com.flowforge.dto.Dtos;

import com.flowforge.config.LimitsProperties;
import com.flowforge.engine.Definition;
import com.flowforge.engine.WorkflowEngine;
import com.flowforge.entity.Workflow;
import com.flowforge.entity.WorkflowRun;
import com.flowforge.entity.WorkflowVersion;
import com.flowforge.repository.WorkflowRepository;
import com.flowforge.repository.WorkflowRunRepository;
import com.flowforge.repository.WorkflowVersionRepository;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api")
public class WorkflowController {
    private static final String EMPTY_DEFINITION =
            "{\"nodes\":[{\"id\":\"trigger-1\",\"type\":\"trigger\",\"name\":\"Manual trigger\","
                    + "\"position\":{\"x\":80,\"y\":160},\"config\":{\"triggerType\":\"manual\"}}],\"edges\":[]}";

    private final WorkflowRepository workflows;
    private final WorkflowVersionRepository versions;
    private final WorkflowRunRepository runs;
    private final WorkflowEngine engine;
    private final LimitsProperties limits;

    public WorkflowController(WorkflowRepository workflows, WorkflowVersionRepository versions,
                              WorkflowRunRepository runs, WorkflowEngine engine, LimitsProperties limits) {
        this.workflows = workflows;
        this.versions = versions;
        this.runs = runs;
        this.engine = engine;
        this.limits = limits;
    }

    private void checkDefinitionSize(String definition) {
        if (definition != null && definition.getBytes(java.nio.charset.StandardCharsets.UTF_8).length
                > limits.getMaxWorkflowJsonBytes()) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE,
                    "Workflow definition too large (max " + limits.getMaxWorkflowJsonBytes() + " bytes)");
        }
    }

    static Long userId(Authentication auth) {
        return (Long) auth.getPrincipal();
    }

    private Workflow owned(Long id, Authentication auth) {
        return workflows.findByIdAndOwnerId(id, userId(auth))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Workflow not found"));
    }

    @GetMapping("/workflows")
    public List<Dtos.WorkflowResponse> list(@RequestParam(required = false) Integer limit, Authentication auth) {
        return workflows.findByOwnerIdOrderByUpdatedAtDesc(userId(auth)).stream()
                .limit(limits.clampPageSize(limit))
                .map(Dtos.WorkflowResponse::of).toList();
    }

    @PostMapping("/workflows")
    @ResponseStatus(HttpStatus.CREATED)
    public Dtos.WorkflowResponse create(@Valid @RequestBody Dtos.WorkflowRequest req, Authentication auth) {
        String definition = req.definition() == null || req.definition().isBlank()
                ? EMPTY_DEFINITION : req.definition();
        checkDefinitionSize(definition);
        Definition.parse(definition).validate(limits);
        Workflow workflow = workflows.save(new Workflow(userId(auth), req.name().trim(),
                req.description(), definition, UUID.randomUUID().toString().replace("-", "")));
        return Dtos.WorkflowResponse.of(workflow);
    }

    @GetMapping("/workflows/{id}")
    public Dtos.WorkflowResponse get(@PathVariable Long id, Authentication auth) {
        return Dtos.WorkflowResponse.of(owned(id, auth));
    }

    @PutMapping("/workflows/{id}")
    public Dtos.WorkflowResponse update(@PathVariable Long id, @Valid @RequestBody Dtos.WorkflowRequest req,
                                        Authentication auth) {
        Workflow workflow = owned(id, auth);
        workflow.setName(req.name().trim());
        workflow.setDescription(req.description());
        if (req.definition() != null && !req.definition().isBlank()) {
            checkDefinitionSize(req.definition());
            Definition.parse(req.definition()).validate(limits);
            workflow.setDraftDefinition(req.definition());
        }
        workflow.touch();
        return Dtos.WorkflowResponse.of(workflows.save(workflow));
    }

    @DeleteMapping("/workflows/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id, Authentication auth) {
        workflows.delete(owned(id, auth));
    }

    /** Snapshots the current draft as a new published version. */
    @PostMapping("/workflows/{id}/publish")
    public Dtos.WorkflowResponse publish(@PathVariable Long id, Authentication auth) {
        Workflow workflow = owned(id, auth);
        Definition.parse(workflow.getDraftDefinition()).validate(limits);
        int nextVersion = workflow.getVersion() + 1;
        versions.save(new WorkflowVersion(workflow.getId(), nextVersion, workflow.getDraftDefinition()));
        workflow.setPublishedDefinition(workflow.getDraftDefinition());
        workflow.setVersion(nextVersion);
        workflow.touch();
        return Dtos.WorkflowResponse.of(workflows.save(workflow));
    }

    @GetMapping("/workflows/{id}/versions")
    public List<Dtos.VersionResponse> listVersions(@PathVariable Long id,
                                                   @RequestParam(required = false) Integer limit, Authentication auth) {
        owned(id, auth);
        return versions.findByWorkflowIdOrderByVersionDesc(id).stream()
                .limit(limits.clampPageSize(limit)).map(Dtos.VersionResponse::of).toList();
    }

    /** Rolls the published definition (and draft) back to a previous version. */
    @PostMapping("/workflows/{id}/rollback/{version}")
    public Dtos.WorkflowResponse rollback(@PathVariable Long id, @PathVariable int version, Authentication auth) {
        Workflow workflow = owned(id, auth);
        WorkflowVersion target = versions.findByWorkflowIdAndVersion(id, version)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Version not found"));
        workflow.setPublishedDefinition(target.getDefinition());
        workflow.setDraftDefinition(target.getDefinition());
        workflow.setVersion(version);
        workflow.touch();
        return Dtos.WorkflowResponse.of(workflows.save(workflow));
    }

    /** Manual run. Uses the published snapshot when present, otherwise the draft. */
    @PostMapping("/workflows/{id}/run")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public Dtos.RunResponse run(@PathVariable Long id,
                                @RequestBody(required = false) Dtos.RunRequest req, Authentication auth) {
        Workflow workflow = owned(id, auth);
        String definition = workflow.getPublishedDefinition() != null
                ? workflow.getPublishedDefinition() : workflow.getDraftDefinition();
        Map<String, Object> input = req == null || req.input() == null ? Map.of() : req.input();
        WorkflowRun run = engine.startRun(workflow, definition, input, "manual");
        return Dtos.RunResponse.of(run, List.of());
    }

    @GetMapping("/workflows/{id}/runs")
    public List<Dtos.RunResponse> workflowRuns(@PathVariable Long id,
                                               @RequestParam(required = false) Integer limit, Authentication auth) {
        owned(id, auth);
        return runs.findByWorkflowIdOrderByCreatedAtDesc(id).stream()
                .limit(limits.clampPageSize(limit))
                .map(r -> Dtos.RunResponse.of(r, null)).toList();
    }

    /**
     * Public webhook trigger. The unguessable token in the URL is the credential;
     * the published definition is executed with the JSON body as input variables.
     */
    @PostMapping("/webhooks/{token}")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public Dtos.RunResponse webhook(@PathVariable String token,
                                    @RequestBody(required = false) Map<String, Object> input) {
        Workflow workflow = workflows.findByWebhookToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown webhook token"));
        if (workflow.getPublishedDefinition() == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Workflow is not published yet");
        }
        WorkflowRun run = engine.startRun(workflow, workflow.getPublishedDefinition(),
                input == null ? Map.of() : input, "webhook");
        return Dtos.RunResponse.of(run, List.of());
    }
}
