package com.flowforge.repository;
import com.flowforge.entity.Workflow;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
public interface WorkflowRepository extends JpaRepository<Workflow, Long> {
 List<Workflow> findByOwnerIdOrderByUpdatedAtDesc(Long ownerId); Optional<Workflow> findByIdAndOwnerId(Long id, Long ownerId); Optional<Workflow> findByWebhookToken(String webhookToken);
}
