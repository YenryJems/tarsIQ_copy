package edu.citu.tarsiq.room.repository;

import java.util.List;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import edu.citu.tarsiq.room.entity.RoomMember;
import edu.citu.tarsiq.room.entity.RoomMemberStatus;

@Repository
public interface RoomMemberRepository extends JpaRepository<RoomMember, Long> {

    @Query(value = "select case when count(*) > 0 then true else false end from room_members where room_id = :roomId and user_id = :userId and membership_status = 'ACTIVE'", nativeQuery = true)
    boolean existsByRoomIdAndUserId(@Param("roomId") Long roomId, @Param("userId") Long userId);

    java.util.Optional<RoomMember> findByRoomIdAndUserId(Long roomId, Long userId);

    @EntityGraph(attributePaths = {"room", "room.proctor"})
    List<RoomMember> findByUserIdAndMembershipStatusOrderByJoinedAtDesc(Long userId, RoomMemberStatus membershipStatus);

    @EntityGraph(attributePaths = {"user"})
    List<RoomMember> findByRoomIdOrderByJoinedAtAsc(Long roomId);

    long countByRoomIdAndMembershipStatus(Long roomId, RoomMemberStatus membershipStatus);

    long countByRoomId(Long roomId);
}
