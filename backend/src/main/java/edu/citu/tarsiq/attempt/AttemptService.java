package edu.citu.tarsiq.attempt;

import edu.citu.tarsiq.attempt.dto.AttemptResponse;
import edu.citu.tarsiq.attempt.dto.GradeAttemptAnswerRequest;
import edu.citu.tarsiq.attempt.dto.ReopenAttemptRequest;
import edu.citu.tarsiq.attempt.dto.SubmitAttemptRequest;
import edu.citu.tarsiq.attempt.dto.SubmitMicroDefenseRequest;
import edu.citu.tarsiq.attempt.dto.TriageDecisionRequest;
import edu.citu.tarsiq.attempt.entity.Attempt;
import edu.citu.tarsiq.attempt.entity.AttemptAnswer;
import edu.citu.tarsiq.attempt.entity.MicroDefense;
import edu.citu.tarsiq.attempt.entity.TriageStatus;
import edu.citu.tarsiq.attempt.repository.AttemptRepository;
import edu.citu.tarsiq.attempt.repository.ExamProgressRepository;
import edu.citu.tarsiq.attempt.repository.MicroDefenseRepository;
import edu.citu.tarsiq.auth.UserAccountService;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.common.exception.BadRequestException;
import edu.citu.tarsiq.common.exception.ConflictException;
import edu.citu.tarsiq.common.exception.ForbiddenException;
import edu.citu.tarsiq.common.exception.ResourceNotFoundException;
import edu.citu.tarsiq.quiz.QuestionAnswerCodec;
import edu.citu.tarsiq.quiz.entity.Question;
import edu.citu.tarsiq.quiz.entity.QuestionType;
import edu.citu.tarsiq.quiz.entity.Quiz;
import edu.citu.tarsiq.quiz.repository.QuizRepository;
import edu.citu.tarsiq.room.RoomAccessGuard;
import edu.citu.tarsiq.room.entity.RoomRole;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AttemptService {

    private static final int MAX_MICRO_DEFENSES_PER_ATTEMPT = 2;
    private static final int DEFAULT_ESSAY_EXPECTED_SECONDS = 150;
    private static final long TIME_LIMIT_GRACE_SECONDS = 60L;

    private final AttemptRepository attemptRepository;
    private final MicroDefenseRepository microDefenseRepository;
    private final ExamProgressRepository examProgressRepository;
    private final QuizRepository quizRepository;
    private final UserAccountService userAccountService;
    private final RoomAccessGuard roomAccessGuard;
    private final AnomalyEvaluator anomalyEvaluator;
    private final MicroDefenseAiEvaluator microDefenseAiEvaluator;
    private final AttemptMapper attemptMapper;

    @Transactional
    public AttemptResponse submitAttempt(
            Long quizId,
            SubmitAttemptRequest request,
            String userEmail
    ) {
        User user = userAccountService.requireByEmail(userEmail);
        Quiz quiz = quizRepository.findById(quizId)
                .orElseThrow(() -> new ResourceNotFoundException("Quiz", "id", quizId));

        RoomRole role = roomAccessGuard.requireParticipantRole(
                quiz.getRoom(),
                user,
                "You must join this room before taking its tests"
        );
        boolean isProctor = role == RoomRole.PROCTOR;
        if (!isProctor && !quiz.isPublished()) {
            throw new ForbiddenException("This test is not published yet");
        }
        if (!isProctor && quiz.getDeadlineAt() != null && Instant.now().isAfter(quiz.getDeadlineAt())) {
            throw new BadRequestException("This exam is past its submission deadline");
        }
        List<Attempt> reopenedAttemptsToConsume = List.of();
        if (!isProctor && !quiz.isAllowRetake()) {
            // Serialize concurrent single-attempt submissions on the quiz row
            quizRepository.findByIdForUpdate(quizId);
            if (attemptRepository.existsByQuizIdAndTestTakerId(quizId, user.getId())) {
                reopenedAttemptsToConsume = attemptRepository
                        .findByQuizIdAndTestTakerIdAndReopenAllowedTrue(quizId, user.getId());
                if (reopenedAttemptsToConsume == null || reopenedAttemptsToConsume.isEmpty()) {
                    throw new ConflictException(
                            "You have already completed this exam. Ask your proctor to reopen it if a retake is needed."
                    );
                }
            }
        }

        Map<Long, Question> questionById = quiz.getQuestions().stream()
                .collect(Collectors.toMap(Question::getId, Function.identity()));

        var savedProgressOpt = examProgressRepository != null
                ? examProgressRepository.findByQuizIdAndTestTakerId(quizId, user.getId())
                : java.util.Optional.<edu.citu.tarsiq.attempt.entity.ExamProgress>empty();

        if (!isProctor && quiz.getTimeLimitMinutes() != null && quiz.getTimeLimitMinutes() > 0) {
            long maxAllowedSeconds = quiz.getTimeLimitMinutes() * 60L + TIME_LIMIT_GRACE_SECONDS;
            if (savedProgressOpt.isPresent() && savedProgressOpt.get().getStartedAt() != null) {
                Instant allowedUntil = savedProgressOpt.get().getStartedAt().plusSeconds(maxAllowedSeconds);
                if (Instant.now().isAfter(allowedUntil)) {
                    throw new BadRequestException("This exam has exceeded its allowed time limit");
                }
            }
        }

        Map<Long, Integer> savedTabSwitches = savedProgressOpt
                .map(p -> ExamProgressService.parseLongIntMap(p.getTabSwitchesJson()))
                .orElse(Map.of());
        Map<Long, Integer> savedFullscreenExits = savedProgressOpt
                .map(p -> ExamProgressService.parseLongIntMap(p.getFullscreenExitsJson()))
                .orElse(Map.of());
        Map<Long, Integer> savedTimeSpent = savedProgressOpt
                .map(p -> ExamProgressService.parseLongIntMap(p.getTimeSpentJson()))
                .orElse(Map.of());

        int score = 0;
        int totalTabSwitches = 0;
        int totalFullscreenExits = 0;
        int totalTimeSeconds = 0;
        int answeredCount = 0;
        boolean anyFlagged = false;

        Attempt attempt = Attempt.builder()
                .quiz(quiz)
                .testTaker(user)
                .totalQuestions(quiz.getQuestions().size())
                .build();

        List<AttemptAnswer> flaggedAnswers = new ArrayList<>();
        Set<Long> seenQuestionIds = new HashSet<>();

        for (SubmitAttemptRequest.AnswerSubmission sub : request.answers()) {
            if (!seenQuestionIds.add(sub.questionId())) {
                throw new BadRequestException("Duplicate answer submitted for question " + sub.questionId());
            }
            Question question = questionById.get(sub.questionId());
            if (question == null) {
                throw new BadRequestException("Question " + sub.questionId() + " does not belong to this quiz");
            }

            QuestionType type = question.resolvedQuestionType();
            String selected = null;
            String answerText = null;
            boolean isCorrect = false;
            boolean manuallyGraded = false;

            if (type == QuestionType.MULTIPLE_CHOICE) {
                String normalized = sub.selectedOption() != null
                        ? sub.selectedOption().trim().toUpperCase(Locale.ROOT)
                        : "";
                if (!normalized.isEmpty()) {
                    selected = normalized;
                    answeredCount++;
                    isCorrect = normalized.equalsIgnoreCase(question.getCorrectOption());
                }
            } else if (type == QuestionType.IDENTIFICATION) {
                String rawText = sub.answerText() != null ? sub.answerText().trim() : "";
                if (!rawText.isEmpty()) {
                    answerText = rawText;
                    answeredCount++;
                    isCorrect = QuestionAnswerCodec.matchesIdentificationAnswer(
                            rawText,
                            question.getCorrectAnswer(),
                            question.isCaseSensitive()
                    );
                }
            } else {
                // ESSAY — checked manually by Proctor inside Results & review
                String rawText = sub.answerText() != null ? sub.answerText().trim() : "";
                if (!rawText.isEmpty()) {
                    answerText = rawText;
                    answeredCount++;
                }
                isCorrect = false;
                manuallyGraded = false;
            }

            if (isCorrect) {
                score++;
            }

            int effectiveTabSwitches = Math.max(
                    sub.tabSwitches(),
                    savedTabSwitches.getOrDefault(question.getId(), 0)
            );
            int effectiveFullscreenExits = Math.max(
                    sub.resolvedFullscreenExits(),
                    savedFullscreenExits.getOrDefault(question.getId(), 0)
            );
            int effectiveTimeSpent = Math.max(
                    Math.max(0, sub.timeSpentSeconds()),
                    savedTimeSpent.getOrDefault(question.getId(), 0)
            );
            totalTabSwitches += effectiveTabSwitches;
            totalFullscreenExits += effectiveFullscreenExits;
            totalTimeSeconds += effectiveTimeSpent;
            AnomalyEvaluator.AnomalyResult anomaly = anomalyEvaluator.evaluate(
                    question,
                    isCorrect,
                    answerText,
                    effectiveTimeSpent,
                    effectiveTabSwitches,
                    effectiveFullscreenExits
            );

            if (anomaly.flagged()) {
                anyFlagged = true;
            }

            AttemptAnswer answer = AttemptAnswer.builder()
                    .question(question)
                    .selectedOption(selected)
                    .answerText(answerText)
                    .correct(isCorrect)
                    .manuallyGraded(manuallyGraded)
                    .timeSpentSeconds(effectiveTimeSpent)
                    .tabSwitches(effectiveTabSwitches)
                    .fullscreenExits(effectiveFullscreenExits)
                    .flagged(anomaly.flagged())
                    .flagReason(anomaly.flagReason())
                    .build();

            attempt.addAnswer(answer);
            if (anomaly.flagged()) {
                flaggedAnswers.add(answer);
            }
        }

        if (!isProctor && quiz.getTimeLimitMinutes() != null && quiz.getTimeLimitMinutes() > 0) {
            long maxAllowedSeconds = quiz.getTimeLimitMinutes() * 60L + TIME_LIMIT_GRACE_SECONDS;
            if (totalTimeSeconds > maxAllowedSeconds) {
                throw new BadRequestException("This exam has exceeded its allowed time limit");
            }
        }

        int effectiveSubmittedItems = answeredCount > 0 ? answeredCount : request.answers().size();
        double averageFinishTimeSeconds = effectiveSubmittedItems > 0
                ? Math.round(((double) totalTimeSeconds / effectiveSubmittedItems) * 10.0) / 10.0
                : 0.0;

        attempt.setScore(score);
        attempt.setTotalTabSwitches(totalTabSwitches);
        attempt.setTotalFullscreenExits(totalFullscreenExits);
        attempt.setTotalTimeSeconds(totalTimeSeconds);
        attempt.setAnsweredQuestionsCount(effectiveSubmittedItems);
        attempt.setAverageFinishTimeSeconds(averageFinishTimeSeconds);
        attempt.setTriageStatus(anyFlagged ? TriageStatus.NEEDS_WATCHING : TriageStatus.VERIFIED);
        attempt.setProctorApproved(!anyFlagged);

        if (!reopenedAttemptsToConsume.isEmpty()) {
            for (Attempt prior : reopenedAttemptsToConsume) {
                prior.setReopenAllowed(false);
            }
            attemptRepository.saveAll(reopenedAttemptsToConsume);
        }

        Attempt savedAttempt = attemptRepository.saveAndFlush(attempt);
        if (examProgressRepository != null) {
            examProgressRepository.deleteByQuizIdAndTestTakerId(quizId, user.getId());
        }
        List<MicroDefense> createdDefenses = createInitialMicroDefenses(savedAttempt, flaggedAnswers);
        return attemptMapper.toResponse(savedAttempt, createdDefenses, isProctor);
    }

    @Transactional
    public AttemptResponse submitMicroDefense(
            Long attemptId,
            Long microDefenseId,
            SubmitMicroDefenseRequest request,
            String userEmail
    ) {
        User user = userAccountService.requireByEmail(userEmail);
        Attempt attempt = findAttemptOrThrow(attemptId);

        roomAccessGuard.requireParticipantRole(
                attempt.getQuiz().getRoom(),
                user,
                "You no longer have active access to this room"
        );

        if (!attempt.getTestTaker().getId().equals(user.getId())) {
            throw new ForbiddenException("You can only submit Concept Reflection responses for your own attempt");
        }

        MicroDefense defense = microDefenseRepository.findById(microDefenseId)
                .orElseThrow(() -> new ResourceNotFoundException("MicroDefense", "id", microDefenseId));

        if (!defense.getAttempt().getId().equals(attempt.getId())) {
            throw new BadRequestException("Concept Reflection does not belong to this attempt");
        }
        if (defense.getSubmittedAt() != null) {
            throw new ConflictException("Concept Reflection has already been submitted and cannot be overwritten");
        }

        AttemptAnswer flaggedAnswer = defense.getAttemptAnswer();
        String submittedAnswerSummary = flaggedAnswer.getSelectedOption() != null
                ? flaggedAnswer.getSelectedOption()
                : flaggedAnswer.getAnswerText();
        MicroDefenseAiEvaluator.MicroDefenseEvaluation evaluation = microDefenseAiEvaluator.analyzeReflection(
                flaggedAnswer.getQuestion(),
                submittedAnswerSummary,
                defense.getReflectionPrompt(),
                request.reflection(),
                request.timeTakenSeconds(),
                defense.getExpectedTimeSeconds()
        );

        defense.setReflectionText(request.reflection().trim());
        defense.setTimeTakenSeconds(request.timeTakenSeconds());
        defense.setAiFlaggedImplausible(evaluation.flaggedImplausible());
        defense.setAiAnalysis(evaluation.analysis());
        defense.setSubmittedAt(Instant.now());

        microDefenseRepository.saveAndFlush(defense);

        List<MicroDefense> allDefenses = microDefenseRepository.findByAttemptId(attemptId);
        return attemptMapper.toResponse(attempt, allDefenses, false);
    }

    @Transactional
    public AttemptResponse triageAttempt(
            Long attemptId,
            TriageDecisionRequest request,
            String proctorEmail
    ) {
        User proctor = userAccountService.requireByEmail(proctorEmail);
        Attempt attempt = findAttemptOrThrow(attemptId);
        roomAccessGuard.requireProctor(
                attempt.getQuiz().getRoom(),
                proctor,
                "Only the room proctor can review and approve attempts"
        );

        boolean approved = Boolean.TRUE.equals(request.approved());
        attempt.setProctorApproved(approved);
        attempt.setTriageStatus(approved ? TriageStatus.VERIFIED : TriageStatus.NEEDS_WATCHING);
        attempt.setProctorNote(request.proctorNote() != null ? request.proctorNote().trim() : null);

        Attempt saved = attemptRepository.saveAndFlush(attempt);
        List<MicroDefense> defenses = microDefenseRepository.findByAttemptId(attemptId);
        return attemptMapper.toResponse(saved, defenses, true);
    }

    @Transactional
    public AttemptResponse reopenAttempt(
            Long attemptId,
            ReopenAttemptRequest request,
            String proctorEmail
    ) {
        User proctor = userAccountService.requireByEmail(proctorEmail);
        Attempt attempt = findAttemptOrThrow(attemptId);
        roomAccessGuard.requireProctor(
                attempt.getQuiz().getRoom(),
                proctor,
                "Only the room proctor can reopen an exam for a student"
        );

        attempt.setReopenAllowed(Boolean.TRUE.equals(request.reopened()));
        Attempt saved = attemptRepository.saveAndFlush(attempt);
        List<MicroDefense> defenses = microDefenseRepository.findByAttemptId(attemptId);
        return attemptMapper.toResponse(saved, defenses, true);
    }

    @Transactional
    public AttemptResponse gradeAttemptAnswer(
            Long attemptId,
            Long answerId,
            GradeAttemptAnswerRequest request,
            String proctorEmail
    ) {
        User proctor = userAccountService.requireByEmail(proctorEmail);
        Attempt attempt = findAttemptOrThrow(attemptId);
        roomAccessGuard.requireProctor(
                attempt.getQuiz().getRoom(),
                proctor,
                "Only the room proctor can grade student responses"
        );

        AttemptAnswer targetAnswer = attempt.getAnswers().stream()
                .filter(a -> a.getId() != null && a.getId().equals(answerId))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("AttemptAnswer", "id", answerId));

        targetAnswer.setCorrect(Boolean.TRUE.equals(request.correct()));
        targetAnswer.setManuallyGraded(true);

        int recalculatedScore = (int) attempt.getAnswers().stream()
                .filter(AttemptAnswer::isCorrect)
                .count();
        attempt.setScore(recalculatedScore);

        Attempt saved = attemptRepository.saveAndFlush(attempt);
        List<MicroDefense> defenses = microDefenseRepository.findByAttemptId(attemptId);
        return attemptMapper.toResponse(saved, defenses, true);
    }

    @Transactional(readOnly = true)
    public List<AttemptResponse> getAttemptsByRoom(Long roomId, String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);
        RoomRole role = roomAccessGuard.requireParticipantRole(
                roomId,
                user,
                "You do not have access to attempts in this room"
        );

        boolean isProctor = role == RoomRole.PROCTOR;
        List<Attempt> attempts = isProctor
                ? attemptRepository.findByQuizRoomIdOrderBySubmittedAtDesc(roomId)
                : attemptRepository.findByQuizRoomIdAndTestTakerIdOrderBySubmittedAtDesc(roomId, user.getId());

        if (attempts.isEmpty()) {
            return List.of();
        }

        List<Long> attemptIds = attempts.stream().map(Attempt::getId).toList();
        Map<Long, List<MicroDefense>> defensesByAttemptId = microDefenseRepository.findByAttemptIdIn(attemptIds)
                .stream()
                .collect(Collectors.groupingBy(d -> d.getAttempt().getId()));

        return attempts.stream()
                .map(attempt -> attemptMapper.toResponse(
                        attempt,
                        defensesByAttemptId.getOrDefault(attempt.getId(), List.of()),
                        isProctor
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public AttemptResponse getAttemptById(Long attemptId, String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);
        Attempt attempt = findAttemptOrThrow(attemptId);

        RoomRole role = roomAccessGuard.requireParticipantRole(
                attempt.getQuiz().getRoom(),
                user,
                "You do not have access to this attempt"
        );
        boolean isProctor = role == RoomRole.PROCTOR;
        boolean isOwner = attempt.getTestTaker().getId().equals(user.getId());
        if (!isProctor && !isOwner) {
            throw new ForbiddenException("You do not have access to this attempt");
        }

        return attemptMapper.toResponse(attempt, microDefenseRepository.findByAttemptId(attemptId), isProctor);
    }

    @Transactional
    public void deleteAttempt(Long attemptId, String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);
        Attempt attempt = findAttemptOrThrow(attemptId);
        Quiz quiz = attempt.getQuiz();

        RoomRole role = roomAccessGuard.requireParticipantRole(
                quiz.getRoom(),
                user,
                "You do not have permission to delete this attempt"
        );
        boolean isProctor = role == RoomRole.PROCTOR;
        boolean isOwner = attempt.getTestTaker().getId().equals(user.getId());
        if (!isProctor && !isOwner) {
            throw new ForbiddenException("You do not have permission to delete this attempt");
        }

        if (!isProctor) {
            if (!quiz.isAllowRetake() && !attempt.isReopenAllowed()) {
                throw new ForbiddenException(
                        "This exam can only be taken once. Ask your proctor to reopen it before retaking."
                );
            }
            if (quiz.getDeadlineAt() != null && Instant.now().isAfter(quiz.getDeadlineAt())) {
                throw new BadRequestException(
                        "This exam is past its submission deadline and can no longer be retaken."
                );
            }
        }

        microDefenseRepository.deleteByAttemptId(attemptId);
        microDefenseRepository.flush();
        if (examProgressRepository != null && attempt.getTestTaker() != null) {
            examProgressRepository.deleteByQuizIdAndTestTakerId(quiz.getId(), attempt.getTestTaker().getId());
        }
        attemptRepository.delete(attempt);
        attemptRepository.flush();
    }

    private Attempt findAttemptOrThrow(Long attemptId) {
        return attemptRepository.findById(attemptId)
                .orElseThrow(() -> new ResourceNotFoundException("Attempt", "id", attemptId));
    }

    private List<MicroDefense> createInitialMicroDefenses(Attempt savedAttempt, List<AttemptAnswer> flaggedAnswers) {
        List<MicroDefense> createdDefenses = new ArrayList<>();
        int count = 0;
        for (AttemptAnswer flaggedAnswer : flaggedAnswers) {
            if (count >= MAX_MICRO_DEFENSES_PER_ATTEMPT) {
                break;
            }
            String submittedSummary = flaggedAnswer.getSelectedOption() != null
                    ? flaggedAnswer.getSelectedOption()
                    : flaggedAnswer.getAnswerText();
            String prompt = microDefenseAiEvaluator.generatePrompt(
                    flaggedAnswer.getQuestion(),
                    submittedSummary
            );
            MicroDefense defense = MicroDefense.builder()
                    .attempt(savedAttempt)
                    .attemptAnswer(flaggedAnswer)
                    .reflectionPrompt(prompt)
                    .expectedTimeSeconds(DEFAULT_ESSAY_EXPECTED_SECONDS)
                    .build();
            createdDefenses.add(microDefenseRepository.saveAndFlush(defense));
            count++;
        }
        return createdDefenses;
    }
}
