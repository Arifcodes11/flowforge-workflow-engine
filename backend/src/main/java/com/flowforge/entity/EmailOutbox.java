package com.flowforge.entity;
import jakarta.persistence.*;
import java.time.Instant;
/** Persisted email outbox. A real SMTP sender would poll QUEUED rows and mark them SENT. */
@Entity @Table(name="email_outbox", indexes=@Index(name="idx_outbox_owner_created", columnList="ownerId,createdAt"))
public class EmailOutbox {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false,unique=true) private String idempotencyKey;
 private Long runId; private String nodeId; private Long ownerId;
 @Column(nullable=false) private String toAddress;
 private String subject; @Column(columnDefinition="TEXT")private String body;
 @Column(nullable=false) private String status="QUEUED";
 @Column(nullable=false) private Instant createdAt=Instant.now();
 public EmailOutbox(){}
 public EmailOutbox(String key,Long runId,String nodeId,String to,String subject,String body){
  this(key,runId,nodeId,null,to,subject,body);}
 public EmailOutbox(String key,Long runId,String nodeId,Long ownerId,String to,String subject,String body){
  this.idempotencyKey=key;this.runId=runId;this.nodeId=nodeId;this.ownerId=ownerId;this.toAddress=to;this.subject=subject;this.body=body;}
 public Long getId(){return id;} public String getIdempotencyKey(){return idempotencyKey;}
 public Long getRunId(){return runId;} public Long getOwnerId(){return ownerId;} public String getNodeId(){return nodeId;}
 public String getToAddress(){return toAddress;} public String getSubject(){return subject;}
 public String getBody(){return body;} public String getStatus(){return status;} public Instant getCreatedAt(){return createdAt;}
}
