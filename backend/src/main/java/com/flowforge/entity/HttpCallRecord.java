package com.flowforge.entity;
import jakarta.persistence.*;
import java.time.Instant;
/** Records a completed HTTP side effect so a re-executed step returns the stored response instead of calling again. */
@Entity @Table(name="http_call_records")
public class HttpCallRecord {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false,unique=true) private String idempotencyKey;
 private Long runId; private String nodeId;
 private String method; private String url; private int statusCode;
 @Column(columnDefinition="TEXT")private String responseBody;
 @Column(nullable=false) private Instant createdAt=Instant.now();
 public HttpCallRecord(){}
 public HttpCallRecord(String key,Long runId,String nodeId,String method,String url,int statusCode,String responseBody){
  this.idempotencyKey=key;this.runId=runId;this.nodeId=nodeId;this.method=method;this.url=url;this.statusCode=statusCode;this.responseBody=responseBody;}
 public Long getId(){return id;} public String getIdempotencyKey(){return idempotencyKey;}
 public int getStatusCode(){return statusCode;} public String getResponseBody(){return responseBody;}
 public String getMethod(){return method;} public String getUrl(){return url;} public Instant getCreatedAt(){return createdAt;}
}
