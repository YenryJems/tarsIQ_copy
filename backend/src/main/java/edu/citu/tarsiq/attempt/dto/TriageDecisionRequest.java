package edu.citu.tarsiq.attempt.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record TriageDecisionRequest(
        @NotNull(message = "Approved flag is required")
        Boolean approved,

        @Size(max = 1000, message = "Note must be at most 1000 characters")
        String proctorNote
) {}
