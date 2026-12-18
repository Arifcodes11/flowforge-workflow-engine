package com.flowforge.repo;
import com.flowforge.model.EmailOutbox;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.time.Instant;
public interface EmailOutboxRepository extends JpaRepository<EmailOutbox, Long> {
 Optional<EmailOutbox> findByIdempotencyKey(String key); long countByRunId(Long runId); long countByOwnerIdAndCreatedAtAfter(Long ownerId, Instant after);
}
