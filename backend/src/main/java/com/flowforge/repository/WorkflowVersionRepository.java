package com.flowforge.repository;
import com.flowforge.entity.WorkflowVersion;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
import java.time.Instant;
public interface WorkflowVersionRepository extends JpaRepository<WorkflowVersion, Long> {
 List<WorkflowVersion> findByWorkflowIdOrderByVersionDesc(Long workflowId); Optional<WorkflowVersion> findByWorkflowIdAndVersion(Long workflowId, int version);
}
