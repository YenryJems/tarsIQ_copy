package edu.citu.tarsiq.room.dto;

import java.time.Instant;
import java.util.List;

import edu.citu.tarsiq.room.entity.RoomRole;

public record RoomDetailResponse(
        Long id,
        String title,
        String description,
        String joinCode,
        Long proctorId,
        String proctorName,
        RoomRole myRole,
        Instant createdAt,
        List<RoomMemberResponse> members
) {}
