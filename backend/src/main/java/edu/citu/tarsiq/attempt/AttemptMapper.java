package edu.citu.tarsiq.attempt;

import edu.citu.tarsiq.attempt.dto.AttemptAnswerResponse;
import edu.citu.tarsiq.attempt.dto.AttemptResponse;
import edu.citu.tarsiq.attempt.dto.MicroDefenseResponse;
import edu.citu.tarsiq.attempt.entity.Attempt;
import edu.citu.tarsiq.attempt.entity.MicroDefense;
import edu.citu.tarsiq.auth.UserAccountService;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.quiz.QuestionAnswerCodec;
import edu.citu.tarsiq.quiz.entity.QuestionType;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class AttemptMapper {

    public AttemptResponse toResponse(
            Attempt attempt,
            List<MicroDefense> defenses,
            boolean includeProctorTelemetry
    ) {
        List<AttemptAnswerResponse> answerResponses = attempt.getAnswers().stream()
                .map(a -> {
                    QuestionType type = a.getQuestion().resolvedQuestionType();
                    String correctOption = (includeProctorTelemetry && type == QuestionType.MULTIPLE_CHOICE)
                            ? a.getQuestion().getCorrectOption()
                            : null;
                    List<String> acceptedAnswers = (includeProctorTelemetry && type == QuestionType.IDENTIFICATION)
                            ? QuestionAnswerCodec.decodeAcceptedAnswers(a.getQuestion().getCorrectAnswer())
                            : null;
                    String referenceAnswer = (includeProctorTelemetry && type == QuestionType.ESSAY)
                            ? a.getQuestion().getCorrectAnswer()
                            : null;

                    return new AttemptAnswerResponse(
                            a.getId(),
                            a.getQuestion().getId(),
                            a.getQuestion().getQuestionOrder(),
                            type,
                            a.getQuestion().getQuestionText(),
                            a.getSelectedOption(),
                            a.getAnswerText(),
                            correctOption,
                            acceptedAnswers,
                            referenceAnswer,
                            a.isCorrect(),
                            a.isManuallyGraded(),
                            a.getTimeSpentSeconds(),
                            a.getQuestion().getExpectedTimeSeconds() != null ? a.getQuestion().getExpectedTimeSeconds() : 30,
                            includeProctorTelemetry ? a.getTabSwitches() : 0,
                            includeProctorTelemetry ? a.resolvedFullscreenExits() : 0,
                            includeProctorTelemetry && a.isFlagged(),
                            includeProctorTelemetry ? a.getFlagReason() : null
                    );
                })
                .toList();

        List<MicroDefenseResponse> defenseResponses = defenses.stream()
                .map(d -> new MicroDefenseResponse(
                        d.getId(),
                        d.getAttemptAnswer().getId(),
                        d.getAttemptAnswer().getQuestion().getId(),
                        d.getAttemptAnswer().getQuestion().getQuestionText(),
                        d.getReflectionPrompt(),
                        d.getExpectedTimeSeconds(),
                        d.getReflectionText(),
                        d.getTimeTakenSeconds(),
                        includeProctorTelemetry && d.isAiFlaggedImplausible(),
                        includeProctorTelemetry ? d.getAiAnalysis() : null,
                        d.getSubmittedAt()
                ))
                .toList();

        int resolvedTotalTimeSeconds = attempt.getTotalTimeSeconds() != null
                ? attempt.getTotalTimeSeconds()
                : attempt.getAnswers().stream().mapToInt(a -> Math.max(0, a.getTimeSpentSeconds())).sum();

        int resolvedAnsweredCount;
        if (attempt.getAnsweredQuestionsCount() != null) {
            resolvedAnsweredCount = attempt.getAnsweredQuestionsCount();
        } else {
            int nonBlank = (int) attempt.getAnswers().stream()
                    .filter(a -> (a.getSelectedOption() != null && !a.getSelectedOption().isBlank())
                            || (a.getAnswerText() != null && !a.getAnswerText().isBlank()))
                    .count();
            resolvedAnsweredCount = nonBlank > 0 ? nonBlank : attempt.getAnswers().size();
        }

        double resolvedAverageFinishTime = attempt.getAverageFinishTimeSeconds() != null
                ? attempt.getAverageFinishTimeSeconds()
                : (resolvedAnsweredCount > 0
                        ? Math.round(((double) resolvedTotalTimeSeconds / resolvedAnsweredCount) * 10.0) / 10.0
                        : 0.0);

        int pendingManualGradeCount = (int) attempt.getAnswers().stream()
                .filter(a -> a.getQuestion().resolvedQuestionType() == QuestionType.ESSAY && !a.isManuallyGraded())
                .count();

        User taker = attempt.getTestTaker();
        return new AttemptResponse(
                attempt.getId(),
                attempt.getQuiz().getId(),
                attempt.getQuiz().getTitle(),
                attempt.getQuiz().getRoom().getId(),
                taker.getId(),
                UserAccountService.formatFullName(taker),
                taker.getEmail(),
                attempt.getScore(),
                attempt.getTotalQuestions(),
                includeProctorTelemetry ? attempt.getTotalTabSwitches() : 0,
                includeProctorTelemetry ? attempt.resolvedTotalFullscreenExits() : 0,
                resolvedTotalTimeSeconds,
                resolvedAnsweredCount,
                resolvedAverageFinishTime,
                includeProctorTelemetry ? attempt.getTriageStatus() : null,
                includeProctorTelemetry ? Boolean.valueOf(attempt.isProctorApproved()) : null,
                includeProctorTelemetry ? attempt.getProctorNote() : null,
                attempt.isReopenAllowed(),
                pendingManualGradeCount,
                attempt.getSubmittedAt(),
                answerResponses,
                defenseResponses
        );
    }
}
