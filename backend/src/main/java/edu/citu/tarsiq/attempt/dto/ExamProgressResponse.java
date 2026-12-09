package edu.citu.tarsiq.attempt.dto;

import java.time.Instant;
import java.util.Map;

public record ExamProgressResponse(
        Long quizId,
        int currentIndex,
        Integer remainingSeconds,
        Map<String, SaveExamProgressRequest.SavedAnswerEntry> answers,
        Map<String, Integer> timeSpentSeconds,
        Map<String, Boolean> markedForReview,
        Instant updatedAt
) {}
