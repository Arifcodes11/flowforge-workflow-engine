package com.flowforge.entity;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name="workflow_runs", indexes={@Index(name="idx_runs_owner_created", columnList="ownerId,createdAt"), @Index(name="idx_runs_workflow", columnList="workflowId"), @Index(name="idx_runs_status", columnList="status")})
public class WorkflowRun {
 public enum Status { PENDING, RUNNING, WAITING, SUCCEEDED, FAILED, CANCELLED }
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false) private Long workflowId;
 @Column(nullable=false) private Long ownerId;
 @Enumerated(EnumType.STRING) @Column(nullable=false) private Status status=Status.PENDING;
 @Column(nullable=false,columnDefinition="TEXT") private String definition;
 @Column(columnDefinition="TEXT")private String contextJson="{}";
 @Column(columnDefinition="TEXT")private String inputJson="{}";
 private String triggerType="manual";
 @Column(columnDefinition="TEXT")private String error;
 @Column(nullable=false) private Instant createdAt=Instant.now();
 private Instant startedAt; private Instant finishedAt;
 public WorkflowRun(){}
 public WorkflowRun(Long workflowId,Long ownerId,String definition,String inputJson,String triggerType){
  this.workflowId=workflowId;this.ownerId=ownerId;this.definition=definition;this.inputJson=inputJson;this.triggerType=triggerType;}
 public Long getId(){return id;} public Long getWorkflowId(){return workflowId;} public Long getOwnerId(){return ownerId;}
 public Status getStatus(){return status;} public void setStatus(Status s){status=s;}
 public String getDefinition(){return definition;}
 public String getContextJson(){return contextJson;} public void setContextJson(String c){contextJson=c;}
 public String getInputJson(){return inputJson;} public String getTriggerType(){return triggerType;}
 public String getError(){return error;} public void setError(String e){error=e;}
 public Instant getCreatedAt(){return createdAt;} public Instant getStartedAt(){return startedAt;} public void setStartedAt(Instant t){startedAt=t;}
 public Instant getFinishedAt(){return finishedAt;} public void setFinishedAt(Instant t){finishedAt=t;}
}
