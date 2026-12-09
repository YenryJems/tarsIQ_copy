package edu.citu.tarsiq.auth.dto;

import jakarta.validation.constraints.NotBlank;

public record ConfirmProfileChangeRequest(
        @NotBlank(message = "Verification token is required")
        String token
) {}
