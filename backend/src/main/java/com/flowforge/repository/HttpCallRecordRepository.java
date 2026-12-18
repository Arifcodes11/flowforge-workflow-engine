package com.flowforge.repository;
import com.flowforge.entity.HttpCallRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
public interface HttpCallRecordRepository extends JpaRepository<HttpCallRecord, Long> {
 Optional<HttpCallRecord> findByIdempotencyKey(String key);
}
