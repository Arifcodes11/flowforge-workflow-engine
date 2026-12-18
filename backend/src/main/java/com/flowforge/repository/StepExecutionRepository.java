package com.flowforge.repository;
import com.flowforge.entity.StepExecution;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
import java.time.Instant;
public interface StepExecutionRepository extends JpaRepository<StepExecution, Long> {
 List<StepExecution> findByRunIdOrderByIdAsc(Long runId); List<StepExecution> findByStatusAndWakeAtLessThanEqual(StepExecution.Status status, Instant t); List<StepExecution> findByStatusAndNextAttemptAtLessThanEqual(StepExecution.Status status, Instant t); List<StepExecution> findByStatus(StepExecution.Status status); long countByRunId(Long runId);
 Optional<StepExecution> findFirstByStatusAndWakeAtIsNotNullOrderByWakeAtAsc(StepExecution.Status status);
 Optional<StepExecution> findFirstByStatusAndNextAttemptAtIsNotNullOrderByNextAttemptAtAsc(StepExecution.Status status);
}
