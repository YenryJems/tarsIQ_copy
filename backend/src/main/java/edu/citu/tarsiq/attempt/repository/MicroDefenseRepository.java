package edu.citu.tarsiq.attempt.repository;

import edu.citu.tarsiq.attempt.entity.MicroDefense;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface MicroDefenseRepository extends JpaRepository<MicroDefense, Long> {

    List<MicroDefense> findByAttemptId(Long attemptId);

    List<MicroDefense> findByAttemptIdIn(Collection<Long> attemptIds);

    void deleteByAttemptId(Long attemptId);

    void deleteByAttemptIdIn(Collection<Long> attemptIds);
}
