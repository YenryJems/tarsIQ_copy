package edu.citu.tarsiq.attempt.entity;

import java.time.Instant;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "micro_defenses")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MicroDefense {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "attempt_id", nullable = false)
    private Attempt attempt;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "attempt_answer_id", nullable = false, unique = true)
    private AttemptAnswer attemptAnswer;

    @Column(name = "reflection_prompt", columnDefinition = "TEXT")
    private String reflectionPrompt;

    @Builder.Default
    @Column(name = "expected_time_seconds", nullable = false)
    private int expectedTimeSeconds = 150;

    @Column(name = "reflection_text", columnDefinition = "TEXT")
    private String reflectionText;

    @Column(name = "time_taken_seconds")
    private Integer timeTakenSeconds;

    @Builder.Default
    @Column(name = "ai_flagged_implausible", nullable = false)
    private boolean aiFlaggedImplausible = false;

    @Column(name = "ai_analysis", columnDefinition = "TEXT")
    private String aiAnalysis;

    @Column(name = "submitted_at")
    private Instant submittedAt;
}
