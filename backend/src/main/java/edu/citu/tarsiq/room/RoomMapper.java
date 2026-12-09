package edu.citu.tarsiq.room;

import edu.citu.tarsiq.auth.UserAccountService;
import edu.citu.tarsiq.room.dto.RoomDetailResponse;
import edu.citu.tarsiq.room.dto.RoomMemberResponse;
import edu.citu.tarsiq.room.dto.RoomSummaryResponse;
import edu.citu.tarsiq.room.entity.Room;
import edu.citu.tarsiq.room.entity.RoomMember;
import edu.citu.tarsiq.room.entity.RoomRole;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class RoomMapper {

    public RoomSummaryResponse toSummary(Room room, RoomRole myRole, long memberCount) {
        return toSummary(room, myRole, memberCount, 0L, 0L, 0L, 0L);
    }

    public RoomSummaryResponse toSummary(
            Room room,
            RoomRole myRole,
            long memberCount,
            long publishedQuizCount,
            long draftQuizCount,
            long needsReviewCount,
            long myAttemptCount
    ) {
        return new RoomSummaryResponse(
                room.getId(),
                room.getTitle(),
                room.getDescription(),
                myRole == RoomRole.PROCTOR ? room.getJoinCode() : null,
                room.getProctor().getId(),
                UserAccountService.formatFullName(room.getProctor()),
                myRole,
                memberCount,
                publishedQuizCount,
                draftQuizCount,
                needsReviewCount,
                myAttemptCount,
                room.getCreatedAt()
        );
    }

    public RoomDetailResponse toDetail(Room room, RoomRole myRole, List<RoomMember> members) {
        boolean isProctor = myRole == RoomRole.PROCTOR;
        List<RoomMemberResponse> memberResponses = isProctor
                ? members.stream().map(this::toMemberResponse).toList()
                : List.of();

        return new RoomDetailResponse(
                room.getId(),
                room.getTitle(),
                room.getDescription(),
                isProctor ? room.getJoinCode() : null,
                room.getProctor().getId(),
                UserAccountService.formatFullName(room.getProctor()),
                myRole,
                room.getCreatedAt(),
                memberResponses
        );
    }

    private RoomMemberResponse toMemberResponse(RoomMember member) {
        return new RoomMemberResponse(
                member.getId(),
                member.getUser().getId(),
                member.getUser().getFirstName(),
                member.getUser().getLastName(),
                member.getUser().getEmail(),
                member.getJoinedAt(),
                member.getMembershipStatus() != null ? member.getMembershipStatus().name() : "ACTIVE"
        );
    }
}
