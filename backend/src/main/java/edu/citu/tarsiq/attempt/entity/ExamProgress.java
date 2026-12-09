package edu.citu.tarsiq.attempt.entity;

import java.time.Instant;

import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.quiz.entity.Quiz;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(
        name = "exam_progress",
        uniqueConstraints = @UniqueConstraint(columnNames = {"quiz_id", "test_taker_id"})
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ExamProgress {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "quiz_id", nullable = false)
    private Quiz quiz;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "test_taker_id", nullable = false)
    private User testTaker;

    @Builder.Default
    @Column(name = "current_index", nullable = false)
    private int currentIndex = 0;

    @Column(name = "remaining_seconds")
    private Integer remainingSeconds;

    @Column(name = "answers_json", columnDefinition = "TEXT")
    private String answersJson;

    @Column(name = "time_spent_json", columnDefinition = "TEXT")
    private String timeSpentJson;

    @Column(name = "tab_switches_json", columnDefinition = "TEXT")
    private String tabSwitchesJson;

    @Column(name = "fullscreen_exits_json", columnDefinition = "TEXT")
    private String fullscreenExitsJson;

    @Column(name = "marked_for_review_json", columnDefinition = "TEXT")
    private String markedForReviewJson;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (startedAt == null) {
            startedAt = now;
        }
        updatedAt = now;
    }

    @PreUpdate
    protected void touch() {
        updatedAt = Instant.now();
    }
}
