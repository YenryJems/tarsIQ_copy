package edu.citu.tarsiq.room.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import edu.citu.tarsiq.room.entity.Room;

@Repository
public interface RoomRepository extends JpaRepository<Room, Long> {

    @EntityGraph(attributePaths = {"proctor"})
    Optional<Room> findByJoinCodeIgnoreCase(String joinCode);

    boolean existsByJoinCode(String joinCode);

    @EntityGraph(attributePaths = {"proctor"})
    List<Room> findByProctorIdOrderByCreatedAtDesc(Long proctorId);
}
