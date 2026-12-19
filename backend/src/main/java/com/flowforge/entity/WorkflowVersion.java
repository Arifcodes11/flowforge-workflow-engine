package com.flowforge.entity;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name="workflow_versions", uniqueConstraints=@UniqueConstraint(columnNames={"workflowId","version"}))
public class WorkflowVersion {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false) private Long workflowId;
 @Column(nullable=false) private int version;
 @Column(nullable=false,columnDefinition="TEXT") private String definition;
 @Column(nullable=false) private Instant createdAt=Instant.now();
 public WorkflowVersion(){}
 public WorkflowVersion(Long workflowId,int version,String definition){this.workflowId=workflowId;this.version=version;this.definition=definition;}
 public Long getId(){return id;} public Long getWorkflowId(){return workflowId;}
 public int getVersion(){return version;} public String getDefinition(){return definition;}
 public Instant getCreatedAt(){return createdAt;}
}
