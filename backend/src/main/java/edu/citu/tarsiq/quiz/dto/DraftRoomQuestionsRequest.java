package edu.citu.tarsiq.quiz.dto;

import edu.citu.tarsiq.quiz.entity.DifficultyLevel;
import edu.citu.tarsiq.quiz.entity.QuestionType;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

public record DraftRoomQuestionsRequest(
        @NotEmpty(message = "Select at least one room material")
        @Size(max = 3, message = "You can connect at most 3 materials per AI generation")
        List<Long> materialIds,
        QuestionType questionType,
        @Min(value = 1, message = "Question count must be at least 1")
        @Max(value = 15, message = "Question count must be at most 15")
        Integer questionCount,
        DifficultyLevel difficulty
) {
    public QuestionType resolvedQuestionType() {
        return questionType != null ? questionType : QuestionType.MULTIPLE_CHOICE;
    }

    public int resolvedQuestionCount() {
        return questionCount != null ? questionCount : 5;
    }

    public DifficultyLevel resolvedDifficulty() {
        return difficulty != null ? difficulty : DifficultyLevel.MEDIUM;
    }
}
