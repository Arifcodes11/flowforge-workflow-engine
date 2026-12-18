package com.flowforge.repository;
import com.flowforge.entity.WorkflowRun;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
import java.time.Instant;
public interface WorkflowRunRepository extends JpaRepository<WorkflowRun, Long> {
 List<WorkflowRun> findByOwnerIdOrderByCreatedAtDesc(Long ownerId); List<WorkflowRun> findByWorkflowIdOrderByCreatedAtDesc(Long workflowId); Optional<WorkflowRun> findByIdAndOwnerId(Long id, Long ownerId); List<WorkflowRun> findByStatusIn(Collection<WorkflowRun.Status> statuses); long countByOwnerIdAndStatusIn(Long ownerId, Collection<WorkflowRun.Status> statuses); List<WorkflowRun> findByStatusInAndFinishedAtBefore(Collection<WorkflowRun.Status> statuses, Instant before);
}
