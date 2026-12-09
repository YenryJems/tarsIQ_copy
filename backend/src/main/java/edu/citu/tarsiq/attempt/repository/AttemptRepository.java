package edu.citu.tarsiq.attempt.repository;

import java.util.List;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import edu.citu.tarsiq.attempt.entity.Attempt;
import edu.citu.tarsiq.attempt.entity.TriageStatus;

@Repository
public interface AttemptRepository extends JpaRepository<Attempt, Long> {

    @EntityGraph(attributePaths = {"quiz", "quiz.room", "testTaker"})
    List<Attempt> findByQuizIdOrderBySubmittedAtDesc(Long quizId);

    @EntityGraph(attributePaths = {"quiz", "quiz.room", "testTaker"})
    List<Attempt> findByQuizRoomIdOrderBySubmittedAtDesc(Long roomId);

    @EntityGraph(attributePaths = {"quiz", "quiz.room", "testTaker"})
    List<Attempt> findByQuizRoomIdAndTestTakerIdOrderBySubmittedAtDesc(Long roomId, Long testTakerId);

    boolean existsByQuizId(Long quizId);

    boolean existsByQuizIdAndTestTakerId(Long quizId, Long testTakerId);

    boolean existsByQuizIdAndTestTakerIdAndReopenAllowedTrue(Long quizId, Long testTakerId);

    List<Attempt> findByQuizIdAndTestTakerIdAndReopenAllowedTrue(Long quizId, Long testTakerId);

    long countByQuizRoomIdAndTriageStatus(Long roomId, TriageStatus triageStatus);

    long countByQuizRoomIdAndTestTakerId(Long roomId, Long testTakerId);
}
