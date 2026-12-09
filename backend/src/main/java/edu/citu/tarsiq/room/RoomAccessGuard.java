package edu.citu.tarsiq.room;

import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.common.exception.ForbiddenException;
import edu.citu.tarsiq.common.exception.ResourceNotFoundException;
import edu.citu.tarsiq.room.entity.Room;
import edu.citu.tarsiq.room.entity.RoomRole;
import edu.citu.tarsiq.room.repository.RoomMemberRepository;
import edu.citu.tarsiq.room.repository.RoomRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class RoomAccessGuard {

    private final RoomRepository roomRepository;
    private final RoomMemberRepository roomMemberRepository;

    public Room findRoomOrThrow(Long roomId) {
        return roomRepository.findById(roomId)
                .orElseThrow(() -> new ResourceNotFoundException("Room", "id", roomId));
    }

    public Room requireProctor(Long roomId, User user, String forbiddenMessage) {
        Room room = findRoomOrThrow(roomId);
        requireProctor(room, user, forbiddenMessage);
        return room;
    }

    public void requireProctor(Room room, User user, String forbiddenMessage) {
        if (!isProctor(room, user)) {
            throw new ForbiddenException(forbiddenMessage);
        }
    }

    public RoomRole requireParticipantRole(Long roomId, User user, String forbiddenMessage) {
        Room room = findRoomOrThrow(roomId);
        return requireParticipantRole(room, user, forbiddenMessage);
    }

    public RoomRole requireParticipantRole(Room room, User user, String forbiddenMessage) {
        if (isProctor(room, user)) {
            return RoomRole.PROCTOR;
        }
        if (roomMemberRepository.existsByRoomIdAndUserId(room.getId(), user.getId())) {
            return RoomRole.TEST_TAKER;
        }
        throw new ForbiddenException(forbiddenMessage);
    }

    public boolean isProctor(Room room, User user) {
        return room.getProctor().getId().equals(user.getId());
    }
}
