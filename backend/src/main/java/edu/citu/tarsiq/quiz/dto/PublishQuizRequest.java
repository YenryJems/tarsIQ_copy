package edu.citu.tarsiq.quiz.dto;

import jakarta.validation.constraints.NotNull;

public record PublishQuizRequest(
        @NotNull(message = "Published flag is required")
        Boolean published
) {}
