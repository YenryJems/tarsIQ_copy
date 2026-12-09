package edu.citu.tarsiq.attempt.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record SubmitMicroDefenseRequest(
        @NotBlank(message = "Reflection response is required")
        @Size(max = 5000, message = "Reflection response must be at most 5000 characters")
        String reflection,

        @Min(value = 1, message = "Time taken must be at least 1 second")
        int timeTakenSeconds
) {}
