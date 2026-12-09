package edu.citu.tarsiq.quiz.dto;

import edu.citu.tarsiq.quiz.entity.DifficultyLevel;
import edu.citu.tarsiq.quiz.entity.GroundingMode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public record CreateManualQuizRequest(
        @NotBlank(message = "Quiz title is required")
        @Size(max = 255, message = "Title must be at most 255 characters")
        String title,

        @Size(max = 2000, message = "Description must be at most 2000 characters")
        String description,

        Long materialId,

        GroundingMode groundingMode,

        List<Long> referenceMaterialIds,

        DifficultyLevel difficulty,

        @Min(value = 1, message = "Time limit must be at least 1 minute")
        @Max(value = 180, message = "Time limit must be at most 180 minutes")
        Integer timeLimitMinutes,

        Boolean publishImmediately,

        Boolean allowRetake,

        Instant deadlineAt,

        @Valid
        @NotEmpty(message = "Quiz must contain at least one question")
        List<UpdateQuizRequest.QuestionUpdateItem> questions
) {
    public CreateManualQuizRequest(
            String title,
            String description,
            Long materialId,
            DifficultyLevel difficulty,
            Integer timeLimitMinutes,
            Boolean publishImmediately,
            List<UpdateQuizRequest.QuestionUpdateItem> questions
    ) {
        this(title, description, materialId, null, null, difficulty, timeLimitMinutes, publishImmediately, false, null, questions);
    }

    public CreateManualQuizRequest(
            String title,
            String description,
            Long materialId,
            DifficultyLevel difficulty,
            Integer timeLimitMinutes,
            Boolean publishImmediately,
            Boolean allowRetake,
            Instant deadlineAt,
            List<UpdateQuizRequest.QuestionUpdateItem> questions
    ) {
        this(title, description, materialId, null, null, difficulty, timeLimitMinutes, publishImmediately, allowRetake, deadlineAt, questions);
    }

    public DifficultyLevel resolvedDifficulty() {
        return difficulty != null ? difficulty : DifficultyLevel.MEDIUM;
    }

    public int resolvedTimeLimitMinutes() {
        return timeLimitMinutes != null ? timeLimitMinutes : 20;
    }

    public boolean resolvedPublishImmediately() {
        return Boolean.TRUE.equals(publishImmediately);
    }

    public boolean resolvedAllowRetake() {
        return Boolean.TRUE.equals(allowRetake);
    }
}
