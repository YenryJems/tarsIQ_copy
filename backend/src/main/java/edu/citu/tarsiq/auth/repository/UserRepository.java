package edu.citu.tarsiq.auth.repository;

import edu.citu.tarsiq.auth.entity.Role;
import edu.citu.tarsiq.auth.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmail(String email);

    Optional<User> findByEmailVerificationTokenHash(String tokenHash);

    Optional<User> findByPasswordResetTokenHash(String tokenHash);

    Optional<User> findByProfileChangeTokenHash(String tokenHash);

    boolean existsByEmail(String email);

    List<User> findByRole(Role role);
}

