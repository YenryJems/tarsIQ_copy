package edu.citu.tarsiq.material.repository;

import edu.citu.tarsiq.material.entity.StudyGuide;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface StudyGuideRepository extends JpaRepository<StudyGuide, Long> {

    List<StudyGuide> findByRoomIdAndOwnerIdOrderByUpdatedAtDesc(Long roomId, Long ownerId);

    void deleteByRoomId(Long roomId);
}
