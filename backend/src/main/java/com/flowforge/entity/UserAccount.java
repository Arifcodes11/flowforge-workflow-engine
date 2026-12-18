package com.flowforge.entity;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name="users")
public class UserAccount {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false,unique=true) private String email;
 @Column(nullable=false) private String passwordHash;
 private String name;
 @Column(nullable=false) private Instant createdAt=Instant.now();
 public UserAccount(){}
 public UserAccount(String email,String passwordHash,String name){this.email=email;this.passwordHash=passwordHash;this.name=name;}
 public Long getId(){return id;} public String getEmail(){return email;}
 public String getPasswordHash(){return passwordHash;} public String getName(){return name;}
 public Instant getCreatedAt(){return createdAt;}
}
