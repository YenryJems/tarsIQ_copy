package edu.citu.tarsiq.room.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record JoinRoomRequest(
        @NotBlank(message = "Join code is required")
        @Size(max = 12, message = "Join code must not exceed 12 characters")
        String joinCode
) {}
