package edu.citu.tarsiq.attempt.dto;

import jakarta.validation.constraints.NotNull;

public record ReopenAttemptRequest(
        @NotNull(message = "Reopened status is required")
        Boolean reopened
) {}
