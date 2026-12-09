package edu.citu.tarsiq.room.dto;

import java.time.Instant;

public record RoomMemberResponse(
        Long id,
        Long userId,
        String firstName,
        String lastName,
        String email,
        Instant joinedAt,
        String membershipStatus
) {}
