package com.flowforge.entity;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name="step_executions", uniqueConstraints=@UniqueConstraint(columnNames={"runId","nodeId"}), indexes={@Index(name="idx_steps_run", columnList="runId"), @Index(name="idx_steps_status_wake", columnList="status,wakeAt"), @Index(name="idx_steps_status_retry", columnList="status,nextAttemptAt")})
public class StepExecution {
 public enum Status { PENDING, RUNNING, WAITING, RETRY_WAIT, SUCCEEDED, FAILED, SKIPPED, CANCELLED }
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false) private Long runId;
 @Column(nullable=false) private String nodeId;
 @Column(nullable=false) private String nodeType;
 private String nodeName;
 @Enumerated(EnumType.STRING) @Column(nullable=false) private Status status=Status.PENDING;
 @Column(nullable=false) private int attempts=0;
 @Column(nullable=false) private int maxAttempts=1;
 private Instant nextAttemptAt; private Instant wakeAt;
 @Column(nullable=false,unique=true) private String idempotencyKey;
 @Column(columnDefinition="TEXT")private String outputJson; @Column(columnDefinition="TEXT")private String log; @Column(columnDefinition="TEXT")private String error;
 private Instant startedAt; private Instant finishedAt;
 public StepExecution(){}
 public StepExecution(Long runId,String nodeId,String nodeType,String nodeName,int maxAttempts,String idempotencyKey){
  this.runId=runId;this.nodeId=nodeId;this.nodeType=nodeType;this.nodeName=nodeName;this.maxAttempts=maxAttempts;this.idempotencyKey=idempotencyKey;}
 public Long getId(){return id;} public Long getRunId(){return runId;} public String getNodeId(){return nodeId;}
 public String getNodeType(){return nodeType;} public String getNodeName(){return nodeName;}
 public Status getStatus(){return status;} public void setStatus(Status s){status=s;}
 public int getAttempts(){return attempts;} public void setAttempts(int a){attempts=a;}
 public int getMaxAttempts(){return maxAttempts;} public void setMaxAttempts(int m){maxAttempts=m;}
 public Instant getNextAttemptAt(){return nextAttemptAt;} public void setNextAttemptAt(Instant t){nextAttemptAt=t;}
 public Instant getWakeAt(){return wakeAt;} public void setWakeAt(Instant t){wakeAt=t;}
 public String getIdempotencyKey(){return idempotencyKey;}
 public String getOutputJson(){return outputJson;} public void setOutputJson(String o){outputJson=o;}
 public String getLog(){return log;} public void setLog(String l){log=l;}
 public String getError(){return error;} public void setError(String e){error=e;}
 public Instant getStartedAt(){return startedAt;} public void setStartedAt(Instant t){startedAt=t;}
 public Instant getFinishedAt(){return finishedAt;} public void setFinishedAt(Instant t){finishedAt=t;}
}
