package edu.citu.tarsiq.attempt.dto;

import java.util.List;

import edu.citu.tarsiq.quiz.entity.QuestionType;

public record AttemptAnswerResponse(
        Long id,
        Long questionId,
        int questionOrder,
        QuestionType questionType,
        String questionText,
        String selectedOption,
        String answerText,
        String correctOption,
        List<String> acceptedAnswers,
        String referenceAnswer,
        boolean correct,
        boolean manuallyGraded,
        int timeSpentSeconds,
        int expectedTimeSeconds,
        int tabSwitches,
        int fullscreenExits,
        boolean flagged,
        String flagReason
) {}
