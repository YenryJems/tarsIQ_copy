package edu.citu.tarsiq.auth.dto;

import edu.citu.tarsiq.auth.entity.Role;

public record CurrentUserResponse(
        Long id,
        String firstName,
        String lastName,
        String email,
        Role role,
        boolean emailNotificationsEnabled
) {
    public CurrentUserResponse(Long id, String firstName, String lastName, String email, Role role) {
        this(id, firstName, lastName, email, role, true);
    }
}
