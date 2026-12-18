package com.flowforge.repo;
import com.flowforge.model.HttpCallRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
public interface HttpCallRecordRepository extends JpaRepository<HttpCallRecord, Long> {
 Optional<HttpCallRecord> findByIdempotencyKey(String key);
}
