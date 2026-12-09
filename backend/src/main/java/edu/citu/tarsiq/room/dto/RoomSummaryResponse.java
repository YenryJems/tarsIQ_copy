package edu.citu.tarsiq.room.dto;

import java.time.Instant;

import edu.citu.tarsiq.room.entity.RoomRole;

public record RoomSummaryResponse(
        Long id,
        String title,
        String description,
        String joinCode,
        Long proctorId,
        String proctorName,
        RoomRole myRole,
        long memberCount,
        long publishedQuizCount,
        long draftQuizCount,
        long needsReviewCount,
        long myAttemptCount,
        Instant createdAt
) {}
