package edu.citu.tarsiq.auth.dto;

import edu.citu.tarsiq.auth.entity.Role;

/** Access-token response. The refresh token is deliberately never exposed in JSON. */
public record AuthResponse(
        String accessToken,
        String tokenType,
        long expiresIn,
        Long id,
        String firstName,
        String lastName,
        String email,
        Role role
) {}
