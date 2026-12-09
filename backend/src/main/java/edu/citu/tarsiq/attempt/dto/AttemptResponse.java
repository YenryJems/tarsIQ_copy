package edu.citu.tarsiq.attempt.dto;

import java.time.Instant;
import java.util.List;

import edu.citu.tarsiq.attempt.entity.TriageStatus;

public record AttemptResponse(
        Long id,
        Long quizId,
        String quizTitle,
        Long roomId,
        Long testTakerId,
        String testTakerName,
        String testTakerEmail,
        int score,
        int totalQuestions,
        int totalTabSwitches,
        int totalFullscreenExits,
        int totalTimeSeconds,
        int answeredQuestionsCount,
        double averageFinishTimeSeconds,
        TriageStatus triageStatus,
        Boolean proctorApproved,
        String proctorNote,
        boolean reopenAllowed,
        int pendingManualGradeCount,
        Instant submittedAt,
        List<AttemptAnswerResponse> answers,
        List<MicroDefenseResponse> microDefenses
) {}
