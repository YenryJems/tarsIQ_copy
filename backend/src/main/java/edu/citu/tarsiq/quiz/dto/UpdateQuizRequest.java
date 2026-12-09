package edu.citu.tarsiq.quiz.dto;

import java.time.Instant;
import java.util.List;

import edu.citu.tarsiq.quiz.entity.DifficultyLevel;
import edu.citu.tarsiq.quiz.entity.GroundingMode;
import edu.citu.tarsiq.quiz.entity.QuestionType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateQuizRequest(
        @NotBlank(message = "Quiz title is required")
        @Size(max = 255, message = "Title must be at most 255 characters")
        String title,

        String description,

        DifficultyLevel difficulty,

        GroundingMode groundingMode,

        List<Long> referenceMaterialIds,

        @Min(value = 1, message = "Time limit must be at least 1 minute")
        @Max(value = 180, message = "Time limit must be at most 180 minutes")
        Integer timeLimitMinutes,

        Boolean allowRetake,

        Instant deadlineAt,

        @Valid
        @NotEmpty(message = "Quiz must contain at least one question")
        List<QuestionUpdateItem> questions
) {
    public record QuestionUpdateItem(
            QuestionType questionType,

            @NotBlank(message = "Question text is required")
            String questionText,

            String optionA,

            String optionB,

            String optionC,

            String optionD,

            @Pattern(regexp = "^([ABCDabcd])?$", message = "Correct option must be A, B, C, or D")
            String correctOption,

            List<@Size(max = 500, message = "Each accepted answer must be at most 500 characters") String> acceptedAnswers,

            Boolean caseSensitive,

            @Size(max = 2000, message = "Reference guide must be at most 2000 characters")
            String referenceAnswer,

            String explanation,

            DifficultyLevel difficulty,

            @Min(value = 5, message = "Expected time must be at least 5 seconds")
            @Max(value = 1200, message = "Expected time must be at most 1200 seconds")
            Integer expectedTimeSeconds,

            Long id
    ) {
        public QuestionUpdateItem(
                QuestionType questionType,
                String questionText,
                String optionA,
                String optionB,
                String optionC,
                String optionD,
                String correctOption,
                List<String> acceptedAnswers,
                Boolean caseSensitive,
                String referenceAnswer,
                String explanation,
                DifficultyLevel difficulty,
                Integer expectedTimeSeconds
        ) {
            this(
                    questionType,
                    questionText,
                    optionA,
                    optionB,
                    optionC,
                    optionD,
                    correctOption,
                    acceptedAnswers,
                    caseSensitive,
                    referenceAnswer,
                    explanation,
                    difficulty,
                    expectedTimeSeconds,
                    null
            );
        }

        public QuestionUpdateItem(
                String questionText,
                String optionA,
                String optionB,
                String optionC,
                String optionD,
                String correctOption,
                String explanation,
                DifficultyLevel difficulty,
                Integer expectedTimeSeconds
        ) {
            this(
                    QuestionType.MULTIPLE_CHOICE,
                    questionText,
                    optionA,
                    optionB,
                    optionC,
                    optionD,
                    correctOption,
                    null,
                    false,
                    null,
                    explanation,
                    difficulty,
                    expectedTimeSeconds,
                    null
            );
        }

        public QuestionType resolvedQuestionType() {
            return questionType != null ? questionType : QuestionType.MULTIPLE_CHOICE;
        }
    }
}
