package edu.citu.tarsiq.attempt.entity;

import edu.citu.tarsiq.quiz.entity.Question;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "attempt_answers")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AttemptAnswer {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "attempt_id", nullable = false)
    private Attempt attempt;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "question_id", nullable = false)
    private Question question;

    @Column(name = "selected_option", length = 1)
    private String selectedOption;

    @Column(name = "answer_text", columnDefinition = "TEXT")
    private String answerText;

    @Column(nullable = false)
    private boolean correct;

    @Column(name = "manually_graded")
    private Boolean manuallyGraded;

    @Column(name = "time_spent_seconds", nullable = false)
    private int timeSpentSeconds;

    @Column(name = "tab_switches", nullable = false)
    private int tabSwitches;

    @Builder.Default
    @Column(name = "fullscreen_exits")
    private Integer fullscreenExits = 0;

    @Column(nullable = false)
    private boolean flagged;

    @Column(name = "flag_reason", length = 255)
    private String flagReason;

    public boolean isManuallyGraded() {
        return Boolean.TRUE.equals(manuallyGraded);
    }

    public int resolvedFullscreenExits() {
        return fullscreenExits != null ? fullscreenExits : 0;
    }
}
