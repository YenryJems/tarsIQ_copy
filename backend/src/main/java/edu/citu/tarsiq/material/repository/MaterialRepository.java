package edu.citu.tarsiq.material.repository;

import edu.citu.tarsiq.material.entity.Material;
import edu.citu.tarsiq.room.entity.Room;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface MaterialRepository extends JpaRepository<Material, Long> {

    List<Material> findByRoom(Room room);

    List<Material> findByRoomIdOrderByCreatedAtDesc(Long roomId);

    List<Material> findByUploadedByIdOrderByCreatedAtDesc(Long uploadedById);

    boolean existsByStorageKey(String storageKey);
}
