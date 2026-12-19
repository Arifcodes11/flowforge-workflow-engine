package com.flowforge.entity;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name="workflows", indexes=@Index(name="idx_workflows_owner", columnList="ownerId"))
public class Workflow {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false) private Long ownerId;
 @Column(nullable=false) private String name;
 private String description;
 @Column(nullable=false,columnDefinition="TEXT") private String draftDefinition;
 @Column(columnDefinition="TEXT")private String publishedDefinition;
 @Column(nullable=false) private int version=0;
 @Column(nullable=false,unique=true) private String webhookToken;
 @Column(nullable=false) private Instant createdAt=Instant.now();
 @Column(nullable=false) private Instant updatedAt=Instant.now();
 public Workflow(){}
 public Workflow(Long ownerId,String name,String description,String draftDefinition,String webhookToken){
  this.ownerId=ownerId;this.name=name;this.description=description;this.draftDefinition=draftDefinition;this.webhookToken=webhookToken;}
 public Long getId(){return id;} public Long getOwnerId(){return ownerId;}
 public String getName(){return name;} public void setName(String n){name=n;}
 public String getDescription(){return description;} public void setDescription(String d){description=d;}
 public String getDraftDefinition(){return draftDefinition;} public void setDraftDefinition(String d){draftDefinition=d;}
 public String getPublishedDefinition(){return publishedDefinition;} public void setPublishedDefinition(String d){publishedDefinition=d;}
 public int getVersion(){return version;} public void setVersion(int v){version=v;}
 public String getWebhookToken(){return webhookToken;}
 public Instant getCreatedAt(){return createdAt;} public Instant getUpdatedAt(){return updatedAt;}
 public void touch(){updatedAt=Instant.now();}
}
