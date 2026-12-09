package edu.citu.tarsiq.attempt;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import edu.citu.tarsiq.attempt.dto.ExamProgressResponse;
import edu.citu.tarsiq.attempt.dto.SaveExamProgressRequest;
import edu.citu.tarsiq.attempt.entity.ExamProgress;
import edu.citu.tarsiq.attempt.repository.AttemptRepository;
import edu.citu.tarsiq.attempt.repository.ExamProgressRepository;
import edu.citu.tarsiq.auth.UserAccountService;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.common.exception.BadRequestException;
import edu.citu.tarsiq.common.exception.ConflictException;
import edu.citu.tarsiq.common.exception.ForbiddenException;
import edu.citu.tarsiq.common.exception.ResourceNotFoundException;
import edu.citu.tarsiq.quiz.entity.Quiz;
import edu.citu.tarsiq.quiz.repository.QuizRepository;
import edu.citu.tarsiq.room.RoomAccessGuard;
import edu.citu.tarsiq.room.entity.RoomRole;
import lombok.RequiredArgsConstructor;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
public class ExamProgressService {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
    private static final TypeReference<Map<String, SaveExamProgressRequest.SavedAnswerEntry>> ANSWERS_MAP_TYPE =
            new TypeReference<>() {};
    private static final TypeReference<Map<String, Integer>> INT_MAP_TYPE = new TypeReference<>() {};
    private static final TypeReference<Map<String, Boolean>> BOOL_MAP_TYPE = new TypeReference<>() {};

    private final ExamProgressRepository examProgressRepository;
    private final AttemptRepository attemptRepository;
    private final QuizRepository quizRepository;
    private final UserAccountService userAccountService;
    private final RoomAccessGuard roomAccessGuard;

    @Transactional(readOnly = true)
    public Optional<ExamProgressResponse> getProgress(Long quizId, String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);
        Quiz quiz = findQuizOrThrow(quizId);
        RoomRole role = roomAccessGuard.requireParticipantRole(
                quiz.getRoom(),
                user,
                "You must join this room before taking its tests"
        );
        if (role != RoomRole.PROCTOR && !quiz.isPublished()) {
            throw new ForbiddenException("This test is not published yet");
        }

        return examProgressRepository.findByQuizIdAndTestTakerId(quizId, user.getId())
                .map(this::toResponse);
    }

    @Transactional
    public ExamProgressResponse saveProgress(
            Long quizId,
            SaveExamProgressRequest request,
            String userEmail
    ) {
        User user = userAccountService.requireByEmail(userEmail);
        Quiz quiz = findQuizOrThrow(quizId);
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
        if (!isProctor && !quiz.isAllowRetake()
                && attemptRepository.existsByQuizIdAndTestTakerId(quizId, user.getId())
                && !attemptRepository.existsByQuizIdAndTestTakerIdAndReopenAllowedTrue(quizId, user.getId())) {
            throw new ConflictException("You have already completed this exam.");
        }

        ExamProgress progress = examProgressRepository.findByQuizIdAndTestTakerId(quizId, user.getId())
                .orElseGet(() -> ExamProgress.builder()
                        .quiz(quiz)
                        .testTaker(user)
                        .startedAt(Instant.now())
                        .build());
        if (progress.getStartedAt() == null) {
            progress.setStartedAt(Instant.now());
        }

        int maxIndex = Math.max(0, quiz.getQuestions().size() - 1);
        progress.setCurrentIndex(Math.min(Math.max(0, request.currentIndex()), maxIndex));

        if (request.remainingSeconds() != null) {
            Integer existingRemaining = progress.getRemainingSeconds();
            int clampedIncoming = Math.max(0, request.remainingSeconds());
            // Never allow remaining time to jump upward across reloads
            progress.setRemainingSeconds(
                    existingRemaining != null ? Math.min(existingRemaining, clampedIncoming) : clampedIncoming
            );
        }

        progress.setAnswersJson(writeJson(request.answers() != null ? request.answers() : Map.of()));
        progress.setMarkedForReviewJson(
                writeJson(request.markedForReview() != null ? request.markedForReview() : Map.of())
        );

        // Merge monotonic timing and tab-switch telemetry so page refreshes never wipe telemetry
        Map<String, Integer> mergedTime = mergeMaxIntMap(
                readIntMap(progress.getTimeSpentJson()),
                request.timeSpentSeconds()
        );
        Map<String, Integer> mergedTabs = mergeMaxIntMap(
                readIntMap(progress.getTabSwitchesJson()),
                request.tabSwitches()
        );
        Map<String, Integer> mergedFullscreen = mergeMaxIntMap(
                readIntMap(progress.getFullscreenExitsJson()),
                request.fullscreenExits()
        );
        progress.setTimeSpentJson(writeJson(mergedTime));
        progress.setTabSwitchesJson(writeJson(mergedTabs));
        progress.setFullscreenExitsJson(writeJson(mergedFullscreen));
        progress.setUpdatedAt(Instant.now());

        ExamProgress saved = examProgressRepository.saveAndFlush(progress);
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public Map<Long, Integer> readSavedTabSwitches(Long quizId, Long testTakerId) {
        return examProgressRepository.findByQuizIdAndTestTakerId(quizId, testTakerId)
                .map(p -> toLongKeyMap(readIntMap(p.getTabSwitchesJson())))
                .orElse(Map.of());
    }

    @Transactional(readOnly = true)
    public Map<Long, Integer> readSavedTimeSpent(Long quizId, Long testTakerId) {
        return examProgressRepository.findByQuizIdAndTestTakerId(quizId, testTakerId)
                .map(p -> toLongKeyMap(readIntMap(p.getTimeSpentJson())))
                .orElse(Map.of());
    }

    @Transactional
    public void clearProgress(Long quizId, Long testTakerId) {
        examProgressRepository.deleteByQuizIdAndTestTakerId(quizId, testTakerId);
    }

    private ExamProgressResponse toResponse(ExamProgress progress) {
        return new ExamProgressResponse(
                progress.getQuiz().getId(),
                progress.getCurrentIndex(),
                progress.getRemainingSeconds(),
                readAnswersMap(progress.getAnswersJson()),
                readIntMap(progress.getTimeSpentJson()),
                readBoolMap(progress.getMarkedForReviewJson()),
                progress.getUpdatedAt()
        );
    }

    private Quiz findQuizOrThrow(Long quizId) {
        return quizRepository.findById(quizId)
                .orElseThrow(() -> new ResourceNotFoundException("Quiz", "id", quizId));
    }

    private static String writeJson(Object value) {
        return OBJECT_MAPPER.writeValueAsString(value);
    }

    private static Map<String, SaveExamProgressRequest.SavedAnswerEntry> readAnswersMap(String json) {
        if (json == null || json.isBlank()) return Map.of();
        try {
            Map<String, SaveExamProgressRequest.SavedAnswerEntry> parsed =
                    OBJECT_MAPPER.readValue(json, ANSWERS_MAP_TYPE);
            return parsed != null ? parsed : Map.of();
        } catch (Exception ignored) {
            return Map.of();
        }
    }

    private static Map<String, Integer> readIntMap(String json) {
        if (json == null || json.isBlank()) return Map.of();
        try {
            Map<String, Integer> parsed = OBJECT_MAPPER.readValue(json, INT_MAP_TYPE);
            return parsed != null ? parsed : Map.of();
        } catch (Exception ignored) {
            return Map.of();
        }
    }

    private static Map<String, Boolean> readBoolMap(String json) {
        if (json == null || json.isBlank()) return Map.of();
        try {
            Map<String, Boolean> parsed = OBJECT_MAPPER.readValue(json, BOOL_MAP_TYPE);
            return parsed != null ? parsed : Map.of();
        } catch (Exception ignored) {
            return Map.of();
        }
    }

    private static Map<String, Integer> mergeMaxIntMap(
            Map<String, Integer> existing,
            Map<String, Integer> incoming
    ) {
        Map<String, Integer> merged = new HashMap<>();
        if (existing != null) {
            existing.forEach((k, v) -> {
                if (k != null && v != null && v >= 0) merged.put(k, v);
            });
        }
        if (incoming != null) {
            incoming.forEach((k, v) -> {
                if (k != null && v != null && v >= 0) {
                    merged.merge(k, v, Math::max);
                }
            });
        }
        return merged;
    }

    public static Map<Long, Integer> parseLongIntMap(String json) {
        return toLongKeyMap(readIntMap(json));
    }

    private static Map<Long, Integer> toLongKeyMap(Map<String, Integer> source) {
        Map<Long, Integer> result = new HashMap<>();
        source.forEach((key, val) -> {
            try {
                if (key != null && val != null && val >= 0) {
                    result.put(Long.parseLong(key), val);
                }
            } catch (NumberFormatException ignored) {
                // ignore non-numeric key
            }
        });
        return result;
    }
}
