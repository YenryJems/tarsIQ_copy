package edu.citu.tarsiq.attempt.dto;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record SubmitAttemptRequest(
        @Valid
        @NotEmpty(message = "Answers are required")
        List<AnswerSubmission> answers
) {
    public record AnswerSubmission(
            @NotNull(message = "Question ID is required")
            Long questionId,

            @Size(max = 1, message = "Selected option must be a single option letter (A-D)")
            @Pattern(regexp = "^([ABCDabcd])?$", message = "Selected option must be A, B, C, or D")
            String selectedOption,

            @Size(max = 5000, message = "Answer text must be at most 5000 characters")
            String answerText,

            @Min(value = 0, message = "Time spent cannot be negative")
            int timeSpentSeconds,

            @Min(value = 0, message = "Tab switches cannot be negative")
            int tabSwitches,

            @Min(value = 0, message = "Fullscreen exits cannot be negative")
            Integer fullscreenExits
    ) {
        public AnswerSubmission(
                Long questionId,
                String selectedOption,
                int timeSpentSeconds,
                int tabSwitches
        ) {
            this(questionId, selectedOption, null, timeSpentSeconds, tabSwitches, 0);
        }

        public AnswerSubmission(
                Long questionId,
                String selectedOption,
                String answerText,
                int timeSpentSeconds,
                int tabSwitches
        ) {
            this(questionId, selectedOption, answerText, timeSpentSeconds, tabSwitches, 0);
        }

        public int resolvedFullscreenExits() {
            return fullscreenExits != null ? Math.max(0, fullscreenExits) : 0;
        }
    }
}
