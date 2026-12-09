package edu.citu.tarsiq.attempt.dto;

import jakarta.validation.constraints.NotNull;

public record GradeAttemptAnswerRequest(
        @NotNull(message = "Correct decision is required")
        Boolean correct
) {}
