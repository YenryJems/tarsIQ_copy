package edu.citu.tarsiq.auth;

import edu.citu.tarsiq.auth.entity.Role;
import edu.citu.tarsiq.auth.entity.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class UserTest {

    @Test
    @DisplayName("Role enum returns proper Spring Security authority format")
    void roleReturnsGrantedAuthority() {
        assertEquals("ROLE_USER", Role.USER.getAuthority());
    }

    @Test
    @DisplayName("User entity maps Spring Security UserDetails fields correctly")
    void userImplementsUserDetails() {
        User user = User.builder()
                .id(1L)
                .firstName("Chrisnel")
                .lastName("Caipang")
                .email("chrisnel@tarsiq.edu.ph")
                .passwordHash("hashed_password")
                .role(Role.USER)
                .emailNotificationsEnabled(true)
                .build();

        assertEquals("chrisnel@tarsiq.edu.ph", user.getUsername());
        assertEquals("hashed_password", user.getPassword());
        assertTrue(user.isAccountNonExpired());
        assertTrue(user.isAccountNonLocked());
        assertTrue(user.isCredentialsNonExpired());
        assertTrue(user.isEnabled());
        assertTrue(user.isEmailNotificationsEnabled());

        assertEquals(1, user.getAuthorities().size());
        assertEquals("ROLE_USER", user.getAuthorities().iterator().next().getAuthority());
    }

    @Test
    @DisplayName("Unverified users are disabled for authentication")
    void unverifiedUserIsDisabled() {
        User user = User.builder().emailVerified(false).build();

        assertFalse(user.isEnabled());
    }
}
