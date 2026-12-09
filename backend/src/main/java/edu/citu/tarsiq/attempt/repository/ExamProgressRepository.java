package edu.citu.tarsiq.attempt.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import edu.citu.tarsiq.attempt.entity.ExamProgress;

public interface ExamProgressRepository extends JpaRepository<ExamProgress, Long> {

    Optional<ExamProgress> findByQuizIdAndTestTakerId(Long quizId, Long testTakerId);

    void deleteByQuizIdAndTestTakerId(Long quizId, Long testTakerId);

    void deleteByQuizId(Long quizId);
}
