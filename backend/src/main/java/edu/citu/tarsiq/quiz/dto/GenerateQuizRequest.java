package edu.citu.tarsiq.quiz.dto;

import java.time.Instant;

import edu.citu.tarsiq.quiz.entity.DifficultyLevel;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

public record GenerateQuizRequest(
        @Size(max = 255, message = "Title must be at most 255 characters")
        String title,

        @Min(value = 1, message = "Question count must be at least 1")
        @Max(value = 30, message = "Question count must be at most 30")
        Integer questionCount,

        DifficultyLevel difficulty,

        @Min(value = 1, message = "Time limit must be at least 1 minute")
        @Max(value = 180, message = "Time limit must be at most 180 minutes")
        Integer timeLimitMinutes,

        Boolean publishImmediately,

        Boolean allowRetake,

        Instant deadlineAt
) {
    public GenerateQuizRequest(
            String title,
            Integer questionCount,
            DifficultyLevel difficulty,
            Integer timeLimitMinutes,
            Boolean publishImmediately
    ) {
        this(title, questionCount, difficulty, timeLimitMinutes, publishImmediately, false, null);
    }

    public int resolvedQuestionCount() {
        return questionCount != null ? questionCount : 10;
    }

    public DifficultyLevel resolvedDifficulty() {
        return difficulty != null ? difficulty : DifficultyLevel.MEDIUM;
    }

    public int resolvedTimeLimitMinutes() {
        return timeLimitMinutes != null ? timeLimitMinutes : 20;
    }

    public boolean resolvedPublishImmediately() {
        return Boolean.TRUE.equals(publishImmediately);
    }

    public boolean resolvedAllowRetake() {
        return Boolean.TRUE.equals(allowRetake);
    }
}
