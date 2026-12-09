package edu.citu.tarsiq.quiz.repository;

import edu.citu.tarsiq.quiz.entity.Quiz;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface QuizRepository extends JpaRepository<Quiz, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT q FROM Quiz q WHERE q.id = :id")
    Optional<Quiz> findByIdForUpdate(@Param("id") Long id);

    @EntityGraph(attributePaths = {"room", "material"})
    List<Quiz> findByRoomIdOrderByCreatedAtDesc(Long roomId);

    @EntityGraph(attributePaths = {"room", "material"})
    List<Quiz> findByRoomIdAndPublishedTrueOrderByCreatedAtDesc(Long roomId);

    @EntityGraph(attributePaths = {"room", "material"})
    List<Quiz> findByCreatedByIdOrderByCreatedAtDesc(Long createdById);

    @EntityGraph(attributePaths = {"room", "material"})
    List<Quiz> findByMaterialIdOrderByCreatedAtDesc(Long materialId);

    long countByRoomIdAndPublishedTrue(Long roomId);

    long countByRoomIdAndPublishedFalse(Long roomId);
}
