package edu.citu.tarsiq.quiz.entity;

import edu.citu.tarsiq.quiz.entity.DifficultyLevel;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "questions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Question {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "quiz_id", nullable = false)
    private Quiz quiz;

    @Column(name = "question_order", nullable = false)
    private Integer questionOrder;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "question_type", length = 25)
    private QuestionType questionType = QuestionType.MULTIPLE_CHOICE;

    @Column(name = "question_text", nullable = false, columnDefinition = "TEXT")
    private String questionText;

    @Column(name = "option_a", columnDefinition = "TEXT")
    private String optionA;

    @Column(name = "option_b", columnDefinition = "TEXT")
    private String optionB;

    @Column(name = "option_c", columnDefinition = "TEXT")
    private String optionC;

    @Column(name = "option_d", columnDefinition = "TEXT")
    private String optionD;

    @Column(name = "correct_option", length = 1)
    private String correctOption;

    @Column(name = "correct_answer", columnDefinition = "TEXT")
    private String correctAnswer;

    @Builder.Default
    @Column(name = "case_sensitive")
    private Boolean caseSensitive = false;

    @Column(columnDefinition = "TEXT")
    private String explanation;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private DifficultyLevel difficulty = DifficultyLevel.MEDIUM;

    @Builder.Default
    @Column(name = "expected_time_seconds", nullable = false)
    private Integer expectedTimeSeconds = 30;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "grounding_status", length = 20)
    private GroundingStatus groundingStatus = GroundingStatus.UNCHECKED;

    @Column(name = "grounding_note", columnDefinition = "TEXT")
    private String groundingNote;

    public GroundingStatus resolvedGroundingStatus() {
        return groundingStatus != null ? groundingStatus : GroundingStatus.UNCHECKED;
    }

    public QuestionType resolvedQuestionType() {
        return questionType != null ? questionType : QuestionType.MULTIPLE_CHOICE;
    }

    public boolean isCaseSensitive() {
        return Boolean.TRUE.equals(caseSensitive);
    }
}
