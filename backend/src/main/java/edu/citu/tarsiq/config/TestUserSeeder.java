package edu.citu.tarsiq.config;

import edu.citu.tarsiq.auth.entity.Role;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.auth.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Seeds default test user accounts on startup in local development only
 * (never active in {@code prod}, {@code supabase}, or {@code test}).
 */
@Slf4j
@Component
@Profile("dev")
@RequiredArgsConstructor
public class TestUserSeeder implements ApplicationRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(ApplicationArguments args) {
        seedUser("Test", "User", "user@tarsiq.test", "Password123!");
        seedUser("Alex", "Reyes", "proctor@tarsiq.test", "Password123!");
        seedUser("Jamie", "Santos", "student@tarsiq.test", "Password123!");
    }

    private void seedUser(String firstName, String lastName, String email, String rawPassword) {
        if (userRepository.existsByEmail(email)) {
            return;
        }

        User user = User.builder()
                .firstName(firstName)
                .lastName(lastName)
                .email(email)
                .passwordHash(passwordEncoder.encode(rawPassword))
                .role(Role.USER)
                .build();

        userRepository.save(user);
        log.info("Seeded test user account: {} ({} {})", email, firstName, lastName);
    }
}
