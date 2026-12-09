package edu.citu.tarsiq.attempt.entity;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.quiz.entity.Quiz;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "attempts")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Attempt {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "quiz_id", nullable = false)
    private Quiz quiz;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "test_taker_id", nullable = false)
    private User testTaker;

    @Column(nullable = false)
    private int score;

    @Column(name = "total_questions", nullable = false)
    private int totalQuestions;

    @Column(name = "total_tab_switches", nullable = false)
    private int totalTabSwitches;

    @Builder.Default
    @Column(name = "total_fullscreen_exits")
    private Integer totalFullscreenExits = 0;

    @Column(name = "total_time_seconds")
    private Integer totalTimeSeconds;

    @Column(name = "answered_questions_count")
    private Integer answeredQuestionsCount;

    @Column(name = "average_finish_time_seconds")
    private Double averageFinishTimeSeconds;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "triage_status", nullable = false, length = 25)
    private TriageStatus triageStatus = TriageStatus.VERIFIED;

    @Builder.Default
    @Column(name = "proctor_approved", nullable = false)
    private boolean proctorApproved = true;

    @Column(name = "proctor_note", columnDefinition = "TEXT")
    private String proctorNote;

    @Builder.Default
    @Column(name = "reopen_allowed")
    private Boolean reopenAllowed = false;

    @Builder.Default
    @OneToMany(mappedBy = "attempt", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id ASC")
    private List<AttemptAnswer> answers = new ArrayList<>();

    @Column(name = "submitted_at", nullable = false, updatable = false)
    private Instant submittedAt;

    public boolean isReopenAllowed() {
        return Boolean.TRUE.equals(reopenAllowed);
    }

    public int resolvedTotalFullscreenExits() {
        return totalFullscreenExits != null ? totalFullscreenExits : 0;
    }

    public void addAnswer(AttemptAnswer answer) {
        answer.setAttempt(this);
        this.answers.add(answer);
    }

    @PrePersist
    protected void onCreate() {
        if (submittedAt == null) {
            submittedAt = Instant.now();
        }
    }
}
