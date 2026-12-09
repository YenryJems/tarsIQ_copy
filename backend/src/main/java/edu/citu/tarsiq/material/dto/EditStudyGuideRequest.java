package edu.citu.tarsiq.material.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record EditStudyGuideRequest(
        @NotBlank(message = "Edit instruction is required")
        @Size(max = 600, message = "Edit instruction must be at most 600 characters")
        String instruction
) {}
