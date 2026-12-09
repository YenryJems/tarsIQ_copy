package edu.citu.tarsiq.attempt.dto;

import java.util.Map;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

public record SaveExamProgressRequest(
        @Min(value = 0, message = "Question index cannot be negative")
        int currentIndex,

        @Min(value = 0, message = "Remaining seconds cannot be negative")
        Integer remainingSeconds,

        Map<String, @Valid SavedAnswerEntry> answers,

        Map<String, @Min(0) Integer> timeSpentSeconds,

        Map<String, @Min(0) Integer> tabSwitches,

        Map<String, @Min(0) Integer> fullscreenExits,

        Map<String, Boolean> markedForReview
) {
    public SaveExamProgressRequest(
            int currentIndex,
            Integer remainingSeconds,
            Map<String, SavedAnswerEntry> answers,
            Map<String, Integer> timeSpentSeconds,
            Map<String, Integer> tabSwitches,
            Map<String, Boolean> markedForReview
    ) {
        this(currentIndex, remainingSeconds, answers, timeSpentSeconds, tabSwitches, null, markedForReview);
    }

    public record SavedAnswerEntry(
            String selectedOption,

            @Size(max = 5000, message = "Answer text must be at most 5000 characters")
            String answerText
    ) {}
}
