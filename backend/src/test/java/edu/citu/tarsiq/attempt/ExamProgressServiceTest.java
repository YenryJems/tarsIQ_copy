package edu.citu.tarsiq.attempt;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import edu.citu.tarsiq.attempt.dto.ExamProgressResponse;
import edu.citu.tarsiq.attempt.dto.SaveExamProgressRequest;
import edu.citu.tarsiq.attempt.entity.ExamProgress;
import edu.citu.tarsiq.attempt.repository.AttemptRepository;
import edu.citu.tarsiq.attempt.repository.ExamProgressRepository;
import edu.citu.tarsiq.auth.UserAccountService;
import edu.citu.tarsiq.auth.entity.Role;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.auth.repository.UserRepository;
import edu.citu.tarsiq.common.exception.BadRequestException;
import edu.citu.tarsiq.quiz.entity.Question;
import edu.citu.tarsiq.quiz.entity.Quiz;
import edu.citu.tarsiq.quiz.repository.QuizRepository;
import edu.citu.tarsiq.room.RoomAccessGuard;
import edu.citu.tarsiq.room.entity.Room;
import edu.citu.tarsiq.room.repository.RoomMemberRepository;
import edu.citu.tarsiq.room.repository.RoomRepository;

@ExtendWith(MockitoExtension.class)
class ExamProgressServiceTest {

    @Mock private ExamProgressRepository examProgressRepository;
    @Mock private AttemptRepository attemptRepository;
    @Mock private QuizRepository quizRepository;
    @Mock private RoomRepository roomRepository;
    @Mock private RoomMemberRepository roomMemberRepository;
    @Mock private UserRepository userRepository;

    private ExamProgressService examProgressService;

    @BeforeEach
    void setUp() {
        examProgressService = new ExamProgressService(
                examProgressRepository,
                attemptRepository,
                quizRepository,
                new UserAccountService(userRepository),
                new RoomAccessGuard(roomRepository, roomMemberRepository)
        );
    }

    @Test
    @DisplayName("Saves and restores exam progress while preventing timer rollback and preserving max tab-switch counts")
    void savesAndRestoresExamProgressMonotonically() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).email("alan@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(100L).room(room).title("Midterm").published(true).timeLimitMinutes(20).build();
        quiz.addQuestion(Question.builder().id(201L).questionOrder(1).questionText("Q1").build());
        quiz.addQuestion(Question.builder().id(202L).questionOrder(2).questionText("Q2").build());

        ExamProgress existing = ExamProgress.builder()
                .id(1L)
                .quiz(quiz)
                .testTaker(taker)
                .currentIndex(0)
                .remainingSeconds(900)
                .timeSpentJson("{\"201\":25}")
                .tabSwitchesJson("{\"201\":2}")
                .fullscreenExitsJson("{\"201\":1}")
                .build();

        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(taker));
        when(quizRepository.findById(100L)).thenReturn(Optional.of(quiz));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        when(examProgressRepository.findByQuizIdAndTestTakerId(100L, 2L)).thenReturn(Optional.of(existing));
        when(examProgressRepository.saveAndFlush(any(ExamProgress.class))).thenAnswer(inv -> inv.getArgument(0));

        // Incoming save tries to send higher remainingSeconds (1100 > 900) and lower tabSwitches/fullscreenExits
        ExamProgressResponse saved = examProgressService.saveProgress(
                100L,
                new SaveExamProgressRequest(
                        1,
                        1100,
                        Map.of(
                                "201", new SaveExamProgressRequest.SavedAnswerEntry("A", null),
                                "202", new SaveExamProgressRequest.SavedAnswerEntry(null, "CPU")
                        ),
                        Map.of("201", 40, "202", 15),
                        Map.of("201", 0, "202", 1),
                        Map.of("201", 0, "202", 2),
                        Map.of("202", true)
                ),
                "alan@example.com"
        );

        assertEquals(1, saved.currentIndex());
        // Never jumps upward across reloads
        assertEquals(900, saved.remainingSeconds());
        assertEquals("A", saved.answers().get("201").selectedOption());
        assertEquals("CPU", saved.answers().get("202").answerText());
        assertEquals(40, saved.timeSpentSeconds().get("201"));
        assertEquals(Boolean.TRUE, saved.markedForReview().get("202"));

        // Persisted tab switches & fullscreen exits retained max values
        Map<Long, Integer> persistedTabs = ExamProgressService.parseLongIntMap(existing.getTabSwitchesJson());
        assertEquals(2, persistedTabs.get(201L));
        assertEquals(1, persistedTabs.get(202L));

        Map<Long, Integer> persistedExits = ExamProgressService.parseLongIntMap(existing.getFullscreenExitsJson());
        assertEquals(1, persistedExits.get(201L));
        assertEquals(2, persistedExits.get(202L));
    }

    @Test
    @DisplayName("Allows saving unfinished progress when reopened for a specific student and blocks saves past deadline")
    void allowsSavingProgressWhenPerStudentReopenedAndBlocksAfterDeadline() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).email("alan@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz activeQuiz = Quiz.builder().id(100L).room(room).title("Midterm").published(true)
                .allowRetake(false).deadlineAt(Instant.now().plusSeconds(3600)).build();
        activeQuiz.addQuestion(Question.builder().id(201L).questionOrder(1).questionText("Q1").build());

        Quiz expiredQuiz = Quiz.builder().id(101L).room(room).title("Closed Midterm").published(true)
                .allowRetake(true).deadlineAt(Instant.now().minusSeconds(60)).build();
        expiredQuiz.addQuestion(Question.builder().id(202L).questionOrder(1).questionText("Q1").build());

        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(taker));
        when(quizRepository.findById(100L)).thenReturn(Optional.of(activeQuiz));
        when(quizRepository.findById(101L)).thenReturn(Optional.of(expiredQuiz));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        when(attemptRepository.existsByQuizIdAndTestTakerId(100L, 2L)).thenReturn(true);
        when(attemptRepository.existsByQuizIdAndTestTakerIdAndReopenAllowedTrue(100L, 2L)).thenReturn(true);
        when(examProgressRepository.findByQuizIdAndTestTakerId(100L, 2L)).thenReturn(Optional.empty());
        when(examProgressRepository.saveAndFlush(any(ExamProgress.class))).thenAnswer(inv -> inv.getArgument(0));

        SaveExamProgressRequest req = new SaveExamProgressRequest(
                0,
                500,
                Map.of("201", new SaveExamProgressRequest.SavedAnswerEntry("A", null)),
                Map.of("201", 12),
                Map.of(),
                Map.of(),
                Map.of()
        );

        // Per-student reopened taker can still save unfinished progress
        ExamProgressResponse saved = examProgressService.saveProgress(100L, req, "alan@example.com");
        assertEquals(500, saved.remainingSeconds());

        // Past deadline is always blocked
        assertThrows(BadRequestException.class, () -> examProgressService.saveProgress(101L, req, "alan@example.com"));
    }
}
