package edu.citu.tarsiq.attempt;

import edu.citu.tarsiq.attempt.dto.AttemptResponse;
import edu.citu.tarsiq.attempt.dto.GradeAttemptAnswerRequest;
import edu.citu.tarsiq.attempt.dto.ReopenAttemptRequest;
import edu.citu.tarsiq.attempt.dto.SubmitAttemptRequest;
import edu.citu.tarsiq.attempt.dto.SubmitMicroDefenseRequest;
import edu.citu.tarsiq.attempt.dto.TriageDecisionRequest;
import edu.citu.tarsiq.attempt.entity.Attempt;
import edu.citu.tarsiq.attempt.entity.AttemptAnswer;
import edu.citu.tarsiq.attempt.entity.ExamProgress;
import edu.citu.tarsiq.attempt.entity.MicroDefense;
import edu.citu.tarsiq.attempt.entity.TriageStatus;
import edu.citu.tarsiq.attempt.repository.AttemptRepository;
import edu.citu.tarsiq.attempt.repository.ExamProgressRepository;
import edu.citu.tarsiq.attempt.repository.MicroDefenseRepository;
import edu.citu.tarsiq.auth.UserAccountService;
import edu.citu.tarsiq.auth.entity.Role;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.auth.repository.UserRepository;
import edu.citu.tarsiq.common.exception.BadRequestException;
import edu.citu.tarsiq.common.exception.ConflictException;
import edu.citu.tarsiq.common.exception.ForbiddenException;
import edu.citu.tarsiq.quiz.QuestionAnswerCodec;
import edu.citu.tarsiq.quiz.QuizMapper;
import edu.citu.tarsiq.quiz.dto.QuizDetailResponse;
import edu.citu.tarsiq.quiz.entity.DifficultyLevel;
import edu.citu.tarsiq.quiz.entity.Question;
import edu.citu.tarsiq.quiz.entity.QuestionType;
import edu.citu.tarsiq.quiz.entity.Quiz;
import edu.citu.tarsiq.quiz.repository.QuizRepository;
import edu.citu.tarsiq.room.RoomAccessGuard;
import edu.citu.tarsiq.room.entity.Room;
import edu.citu.tarsiq.room.repository.RoomMemberRepository;
import edu.citu.tarsiq.room.repository.RoomRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AttemptServiceTest {

    @Mock private AttemptRepository attemptRepository;
    @Mock private MicroDefenseRepository microDefenseRepository;
    @Mock private ExamProgressRepository examProgressRepository;
    @Mock private QuizRepository quizRepository;
    @Mock private RoomRepository roomRepository;
    @Mock private RoomMemberRepository roomMemberRepository;
    @Mock private UserRepository userRepository;
    @Mock private MicroDefenseAiEvaluator microDefenseAiEvaluator;

    private AttemptService attemptService;

    @BeforeEach
    void setUp() {
        attemptService = new AttemptService(
                attemptRepository,
                microDefenseRepository,
                examProgressRepository,
                quizRepository,
                new UserAccountService(userRepository),
                new RoomAccessGuard(roomRepository, roomMemberRepository),
                new AnomalyEvaluator(),
                microDefenseAiEvaluator,
                new AttemptMapper()
        );
    }

    @Test
    @DisplayName("Clean attempt with normal answer speed and 0 tab switches is marked VERIFIED")
    void marksCleanAttemptVerified() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).firstName("Alan").lastName("Turing")
                .email("alan@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(100L).room(room).title("OS Quiz 1").published(true).build();
        Question q1 = Question.builder()
                .id(200L)
                .questionOrder(1)
                .questionText("What is a semaphore?")
                .optionA("A synchronization primitive")
                .optionB("A disk partition")
                .optionC("A compiler pass")
                .optionD("A network protocol")
                .correctOption("A")
                .difficulty(DifficultyLevel.MEDIUM)
                .expectedTimeSeconds(40)
                .build();
        quiz.addQuestion(q1);

        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(taker));
        when(quizRepository.findById(100L)).thenReturn(Optional.of(quiz));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        final Attempt[] savedEntity = new Attempt[1];
        when(attemptRepository.saveAndFlush(any(Attempt.class))).thenAnswer(inv -> {
            Attempt a = inv.getArgument(0);
            a.setId(500L);
            savedEntity[0] = a;
            return a;
        });

        AttemptResponse response = attemptService.submitAttempt(
                100L,
                new SubmitAttemptRequest(List.of(
                        new SubmitAttemptRequest.AnswerSubmission(200L, "A", 28, 0)
                )),
                "alan@example.com"
        );

        assertEquals(1, response.score());
        assertEquals(28, response.totalTimeSeconds());
        assertEquals(1, response.answeredQuestionsCount());
        assertEquals(28.0, response.averageFinishTimeSeconds());
        // Persisted entity is VERIFIED, while test-taker response hides triage/flag fields
        assertEquals(TriageStatus.VERIFIED, savedEntity[0].getTriageStatus());
        assertTrue(savedEntity[0].isProctorApproved());
        assertNull(response.triageStatus());
        assertNull(response.proctorApproved());
        assertTrue(response.microDefenses().isEmpty());
    }

    @Test
    @DisplayName("Persists item-adjusted average finish time based on answered/submitted items rather than total quiz questions")
    void persistsItemAdjustedAverageFinishTimeForPartialSubmission() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).firstName("Grace").lastName("Hopper")
                .email("grace@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(100L).room(room).title("OS Midterm").published(true).build();
        Question q1 = Question.builder().id(201L).questionOrder(1).questionText("Q1")
                .correctOption("A").difficulty(DifficultyLevel.MEDIUM).expectedTimeSeconds(35).build();
        Question q2 = Question.builder().id(202L).questionOrder(2).questionText("Q2")
                .correctOption("B").difficulty(DifficultyLevel.MEDIUM).expectedTimeSeconds(35).build();
        Question q3 = Question.builder().id(203L).questionOrder(3).questionText("Q3")
                .correctOption("C").difficulty(DifficultyLevel.MEDIUM).expectedTimeSeconds(35).build();
        Question q4 = Question.builder().id(204L).questionOrder(4).questionText("Q4")
                .correctOption("D").difficulty(DifficultyLevel.MEDIUM).expectedTimeSeconds(35).build();
        quiz.addQuestion(q1);
        quiz.addQuestion(q2);
        quiz.addQuestion(q3);
        quiz.addQuestion(q4);

        when(userRepository.findByEmail("grace@example.com")).thenReturn(Optional.of(taker));
        when(quizRepository.findById(100L)).thenReturn(Optional.of(quiz));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        when(attemptRepository.saveAndFlush(any(Attempt.class))).thenAnswer(inv -> {
            Attempt a = inv.getArgument(0);
            a.setId(501L);
            return a;
        });

        // Student submits after answering only 2 of 4 questions (30s + 21s = 51s -> avg 25.5s/item)
        AttemptResponse response = attemptService.submitAttempt(
                100L,
                new SubmitAttemptRequest(List.of(
                        new SubmitAttemptRequest.AnswerSubmission(201L, "A", 30, 0),
                        new SubmitAttemptRequest.AnswerSubmission(202L, "B", 21, 0)
                )),
                "grace@example.com"
        );

        assertEquals(4, response.totalQuestions());
        assertEquals(2, response.answeredQuestionsCount());
        assertEquals(51, response.totalTimeSeconds());
        assertEquals(25.5, response.averageFinishTimeSeconds());
    }

    @Test
    @DisplayName("Fast answer or tab switch flags attempt as NEEDS_WATCHING and triggers ungraded AI Micro-Defense")
    void flagsSuspiciousAttemptAndCreatesMicroDefense() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).firstName("Alan").lastName("Turing")
                .email("alan@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(100L).room(room).title("OS Quiz 1").published(true).build();
        Question q1 = Question.builder()
                .id(200L)
                .questionOrder(1)
                .questionText("Explain deadlock prevention.")
                .optionA("Hold and wait removal")
                .optionB("Option B")
                .optionC("Option C")
                .optionD("Option D")
                .correctOption("A")
                .difficulty(DifficultyLevel.HARD)
                .expectedTimeSeconds(60)
                .build();
        quiz.addQuestion(q1);

        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(taker));
        when(quizRepository.findById(100L)).thenReturn(Optional.of(quiz));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        final Attempt[] savedEntity = new Attempt[1];
        when(attemptRepository.saveAndFlush(any(Attempt.class))).thenAnswer(inv -> {
            Attempt a = inv.getArgument(0);
            a.setId(500L);
            a.getAnswers().get(0).setId(600L);
            savedEntity[0] = a;
            return a;
        });
        when(microDefenseAiEvaluator.generatePrompt(any(), eq("A")))
                .thenReturn("Explain in your own words why removing hold-and-wait prevents deadlock.");
        when(microDefenseRepository.saveAndFlush(any(MicroDefense.class))).thenAnswer(inv -> {
            MicroDefense md = inv.getArgument(0);
            md.setId(700L);
            return md;
        });

        AttemptResponse response = attemptService.submitAttempt(
                100L,
                new SubmitAttemptRequest(List.of(
                        new SubmitAttemptRequest.AnswerSubmission(200L, "A", 3, 2)
                )),
                "alan@example.com"
        );

        assertEquals(1, response.score());
        // Persisted attempt is flagged for Proctor, but test taker response never leaks flag/triage cues
        assertEquals(TriageStatus.NEEDS_WATCHING, savedEntity[0].getTriageStatus());
        assertFalse(savedEntity[0].isProctorApproved());
        assertEquals(2, savedEntity[0].getTotalTabSwitches());
        assertNull(response.triageStatus());
        assertNull(response.proctorApproved());
        assertEquals(0, response.totalTabSwitches());
        assertFalse(response.answers().get(0).flagged());
        assertNull(response.answers().get(0).flagReason());
        // Test taker still receives neutral follow-up check-in prompt
        assertEquals(1, response.microDefenses().size());
        assertEquals(150, response.microDefenses().get(0).expectedTimeSeconds());
    }

    @Test
    @DisplayName("Submitting a long Micro-Defense essay in 30s (vs 150s expected) is flagged by AI plausibility check and Proctor can triage")
    void analyzesMicroDefenseAndAllowsProctorTriage() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).firstName("Alan").lastName("Turing")
                .email("alan@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(100L).room(room).title("OS Quiz 1").published(true).build();
        Question q1 = Question.builder().id(200L).questionOrder(1).questionText("Q1")
                .correctOption("A").expectedTimeSeconds(45).build();
        Attempt attempt = Attempt.builder()
                .id(500L)
                .quiz(quiz)
                .testTaker(taker)
                .score(1)
                .totalQuestions(1)
                .triageStatus(TriageStatus.NEEDS_WATCHING)
                .proctorApproved(false)
                .build();
        AttemptAnswer answer = AttemptAnswer.builder()
                .id(600L)
                .question(q1)
                .selectedOption("A")
                .correct(true)
                .timeSpentSeconds(2)
                .tabSwitches(1)
                .flagged(true)
                .flagReason("SPEED_ANOMALY")
                .build();
        attempt.addAnswer(answer);

        MicroDefense defense = MicroDefense.builder()
                .id(700L)
                .attempt(attempt)
                .attemptAnswer(answer)
                .reflectionPrompt("Explain why A is correct.")
                .expectedTimeSeconds(150)
                .build();

        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(taker));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        when(attemptRepository.findById(500L)).thenReturn(Optional.of(attempt));
        when(microDefenseRepository.findById(700L)).thenReturn(Optional.of(defense));
        when(microDefenseAiEvaluator.analyzeReflection(
                eq(q1), eq("A"), anyString(), anyString(), eq(30), eq(150)
        )).thenReturn(new MicroDefenseAiEvaluator.MicroDefenseEvaluation(
                true,
                "Flagged: Long textbook reflection submitted in 30s vs 150s expected."
        ));
        when(microDefenseRepository.findByAttemptId(500L)).thenReturn(List.of(defense));

        AttemptResponse afterEssay = attemptService.submitMicroDefense(
                500L,
                700L,
                new SubmitMicroDefenseRequest("A very long and suspiciously polished paragraph...", 30),
                "alan@example.com"
        );

        // Persisted MicroDefense holds AI plausibility flag, while test-taker response redacts it
        assertTrue(defense.isAiFlaggedImplausible());
        assertFalse(afterEssay.microDefenses().get(0).aiFlaggedImplausible());
        assertNull(afterEssay.microDefenses().get(0).aiAnalysis());
        assertEquals(30, afterEssay.microDefenses().get(0).timeTakenSeconds());

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(attemptRepository.saveAndFlush(any(Attempt.class))).thenAnswer(inv -> inv.getArgument(0));

        AttemptResponse afterTriage = attemptService.triageAttempt(
                500L,
                new TriageDecisionRequest(true, "Verified during oral check-in."),
                "proctor@example.com"
        );

        assertEquals(TriageStatus.VERIFIED, afterTriage.triageStatus());
        assertEquals(Boolean.TRUE, afterTriage.proctorApproved());
        assertEquals("Verified during oral check-in.", afterTriage.proctorNote());
        assertTrue(afterTriage.microDefenses().get(0).aiFlaggedImplausible());
        assertNotNull(afterTriage.microDefenses().get(0).aiAnalysis());
    }

    @Test
    @DisplayName("Blocks duplicate submission on single-attempt exams and blocks past-deadline submissions")
    void enforcesSingleAttemptAndDeadline() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).email("alan@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();

        Quiz singleAttemptQuiz = Quiz.builder()
                .id(100L).room(room).title("Midterm").published(true).allowRetake(false).build();
        Quiz expiredQuiz = Quiz.builder()
                .id(101L).room(room).title("Expired Quiz").published(true).allowRetake(true)
                .deadlineAt(Instant.now().minusSeconds(60)).build();

        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(taker));
        when(quizRepository.findById(100L)).thenReturn(Optional.of(singleAttemptQuiz));
        when(quizRepository.findById(101L)).thenReturn(Optional.of(expiredQuiz));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        when(attemptRepository.existsByQuizIdAndTestTakerId(100L, 2L)).thenReturn(true);

        SubmitAttemptRequest req = new SubmitAttemptRequest(List.of(
                new SubmitAttemptRequest.AnswerSubmission(200L, "A", 20, 0)
        ));

        assertThrows(ConflictException.class, () -> attemptService.submitAttempt(100L, req, "alan@example.com"));
        assertThrows(BadRequestException.class, () -> attemptService.submitAttempt(101L, req, "alan@example.com"));
    }

    @Test
    @DisplayName("Allows test taker to delete own attempt only when quiz is reopened (allowRetake=true)")
    void deleteAttemptRespectsAllowRetakePolicy() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).email("alan@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();

        Quiz lockedQuiz = Quiz.builder().id(100L).room(room).published(true).allowRetake(false).build();
        Attempt lockedAttempt = Attempt.builder().id(500L).quiz(lockedQuiz).testTaker(taker).build();

        Quiz reopenedQuiz = Quiz.builder().id(101L).room(room).published(true).allowRetake(true).build();
        Attempt reopenedAttempt = Attempt.builder().id(501L).quiz(reopenedQuiz).testTaker(taker).build();

        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(taker));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        when(attemptRepository.findById(500L)).thenReturn(Optional.of(lockedAttempt));
        when(attemptRepository.findById(501L)).thenReturn(Optional.of(reopenedAttempt));

        assertThrows(ForbiddenException.class, () -> attemptService.deleteAttempt(500L, "alan@example.com"));
        verify(attemptRepository, never()).delete(lockedAttempt);

        attemptService.deleteAttempt(501L, "alan@example.com");
        verify(microDefenseRepository).deleteByAttemptId(501L);
        verify(attemptRepository).delete(reopenedAttempt);
    }

    @Test
    @DisplayName("Proctor can reopen an exam specifically for one student without unlocking it for other students")
    void proctorReopensAttemptForSpecificStudentOnly() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User studentA = User.builder().id(2L).firstName("Alan").lastName("Turing").email("alan@example.com").role(Role.USER).build();
        User studentB = User.builder().id(3L).firstName("Grace").lastName("Hopper").email("grace@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz lockedQuiz = Quiz.builder().id(100L).room(room).title("Midterm").published(true).allowRetake(false).build();

        Attempt attemptA = Attempt.builder().id(500L).quiz(lockedQuiz).testTaker(studentA).reopenAllowed(false).build();
        Attempt attemptB = Attempt.builder().id(501L).quiz(lockedQuiz).testTaker(studentB).reopenAllowed(false).build();

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(studentA));
        when(userRepository.findByEmail("grace@example.com")).thenReturn(Optional.of(studentB));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 3L)).thenReturn(true);
        when(attemptRepository.findById(500L)).thenReturn(Optional.of(attemptA));
        when(attemptRepository.findById(501L)).thenReturn(Optional.of(attemptB));
        when(attemptRepository.saveAndFlush(any(Attempt.class))).thenAnswer(inv -> inv.getArgument(0));
        when(microDefenseRepository.findByAttemptId(500L)).thenReturn(List.of());

        AttemptResponse reopened = attemptService.reopenAttempt(
                500L,
                new ReopenAttemptRequest(true),
                "proctor@example.com"
        );
        assertTrue(reopened.reopenAllowed());
        assertFalse(attemptB.isReopenAllowed());

        // Student B is still blocked
        assertThrows(ForbiddenException.class, () -> attemptService.deleteAttempt(501L, "grace@example.com"));

        // Student A can delete and retake
        attemptService.deleteAttempt(500L, "alan@example.com");
        verify(attemptRepository).delete(attemptA);
    }

    @Test
    @DisplayName("Auto-grades Identification with multiple accepted cases and lets Proctor manually grade Essay to update score")
    void gradesIdentificationMultipleCasesAndManualEssay() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).firstName("Alan").lastName("Turing").email("alan@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(100L).room(room).title("Mixed Exam").published(true).build();

        Question qIdCaseInsensitive = Question.builder()
                .id(201L).questionOrder(1).questionType(QuestionType.IDENTIFICATION)
                .questionText("Main processor?").correctAnswer(QuestionAnswerCodec.encodeAcceptedAnswers(List.of("CPU", "Central Processing Unit")))
                .caseSensitive(false).expectedTimeSeconds(30).build();
        Question qIdCaseSensitive = Question.builder()
                .id(202L).questionOrder(2).questionType(QuestionType.IDENTIFICATION)
                .questionText("Exact acronym for Hypertext Transfer Protocol?").correctAnswer(QuestionAnswerCodec.encodeAcceptedAnswers(List.of("HTTP")))
                .caseSensitive(true).expectedTimeSeconds(30).build();
        Question qEssay = Question.builder()
                .id(203L).questionOrder(3).questionType(QuestionType.ESSAY)
                .questionText("Explain context switching.").correctAnswer("Mentions saving and restoring PCB registers.")
                .expectedTimeSeconds(120).build();
        quiz.addQuestion(qIdCaseInsensitive);
        quiz.addQuestion(qIdCaseSensitive);
        quiz.addQuestion(qEssay);

        final Attempt[] savedHolder = new Attempt[1];
        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(taker));
        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(quizRepository.findById(100L)).thenReturn(Optional.of(quiz));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        when(attemptRepository.saveAndFlush(any(Attempt.class))).thenAnswer(inv -> {
            Attempt a = inv.getArgument(0);
            if (a.getId() == null) a.setId(510L);
            long ansId = 600L;
            for (AttemptAnswer ans : a.getAnswers()) {
                if (ans.getId() == null) ans.setId(++ansId);
            }
            savedHolder[0] = a;
            return a;
        });

        AttemptResponse submitted = attemptService.submitAttempt(
                100L,
                new SubmitAttemptRequest(List.of(
                        new SubmitAttemptRequest.AnswerSubmission(201L, null, "central processing unit", 25, 0),
                        new SubmitAttemptRequest.AnswerSubmission(202L, null, "http", 25, 0),
                        new SubmitAttemptRequest.AnswerSubmission(203L, null, "The OS saves registers in the PCB and loads the next process.", 90, 0)
                )),
                "alan@example.com"
        );

        assertEquals(1, submitted.score());
        assertEquals(3, submitted.answeredQuestionsCount());
        assertEquals(1, submitted.pendingManualGradeCount());
        assertTrue(submitted.answers().get(0).correct());
        assertFalse(submitted.answers().get(1).correct());
        assertFalse(submitted.answers().get(2).correct());

        when(attemptRepository.findById(510L)).thenReturn(Optional.of(savedHolder[0]));
        when(microDefenseRepository.findByAttemptId(510L)).thenReturn(List.of());

        AttemptResponse graded = attemptService.gradeAttemptAnswer(
                510L,
                603L,
                new GradeAttemptAnswerRequest(true),
                "proctor@example.com"
        );

        assertEquals(2, graded.score());
        assertEquals(0, graded.pendingManualGradeCount());
        assertTrue(graded.answers().get(2).correct());
        assertTrue(graded.answers().get(2).manuallyGraded());
    }

    @Test
    @DisplayName("MNAR: fast wrong MCQ/Identification and short fast Essay are NOT flagged as speed anomalies")
    void doesNotFlagFastWrongAnswersAsSpeedAnomaly() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).firstName("Ada").lastName("Lovelace")
                .email("ada@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(100L).room(room).title("MNAR Quiz").published(true).build();

        Question qMcq = Question.builder().id(201L).questionOrder(1).questionType(QuestionType.MULTIPLE_CHOICE)
                .questionText("What is paging?").correctOption("A").difficulty(DifficultyLevel.HARD)
                .expectedTimeSeconds(60).build();
        Question qId = Question.builder().id(202L).questionOrder(2).questionType(QuestionType.IDENTIFICATION)
                .questionText("Main memory acronym?").correctAnswer(QuestionAnswerCodec.encodeAcceptedAnswers(List.of("RAM")))
                .caseSensitive(false).difficulty(DifficultyLevel.MEDIUM).expectedTimeSeconds(45).build();
        Question qEssay = Question.builder().id(203L).questionOrder(3).questionType(QuestionType.ESSAY)
                .questionText("Explain virtual memory.").correctAnswer("Rubric")
                .difficulty(DifficultyLevel.HARD).expectedTimeSeconds(120).build();
        quiz.addQuestion(qMcq);
        quiz.addQuestion(qId);
        quiz.addQuestion(qEssay);

        when(userRepository.findByEmail("ada@example.com")).thenReturn(Optional.of(taker));
        when(quizRepository.findById(100L)).thenReturn(Optional.of(quiz));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        final Attempt[] saved = new Attempt[1];
        when(attemptRepository.saveAndFlush(any(Attempt.class))).thenAnswer(inv -> {
            Attempt a = inv.getArgument(0);
            a.setId(520L);
            saved[0] = a;
            return a;
        });

        // Rapid wrong guesses (2s each) + brief 4-word essay (5s) with 0 tab switches and 0 fullscreen exits
        AttemptResponse response = attemptService.submitAttempt(
                100L,
                new SubmitAttemptRequest(List.of(
                        new SubmitAttemptRequest.AnswerSubmission(201L, "B", null, 2, 0, 0),
                        new SubmitAttemptRequest.AnswerSubmission(202L, null, "ROM", 2, 0, 0),
                        new SubmitAttemptRequest.AnswerSubmission(203L, null, "Not sure about this", 5, 0, 0)
                )),
                "ada@example.com"
        );

        assertEquals(0, response.score());
        assertEquals(TriageStatus.VERIFIED, saved[0].getTriageStatus());
        assertTrue(saved[0].isProctorApproved());
        assertTrue(saved[0].getAnswers().stream().noneMatch(AttemptAnswer::isFlagged));
        assertTrue(response.microDefenses().isEmpty());
        verify(microDefenseAiEvaluator, never()).generatePrompt(any(), anyString());
    }

    @Test
    @DisplayName("Fullscreen exit flags FULLSCREEN_EXIT for Proctor and redacts exit counts from Test Taker")
    void flagsFullscreenExitAndRedactsFromTestTaker() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).firstName("Alan").lastName("Turing")
                .email("alan@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(100L).room(room).title("Locked Quiz").published(true).build();
        Question q1 = Question.builder().id(200L).questionOrder(1).questionText("Q1")
                .correctOption("A").difficulty(DifficultyLevel.MEDIUM).expectedTimeSeconds(40).build();
        quiz.addQuestion(q1);

        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(taker));
        when(quizRepository.findById(100L)).thenReturn(Optional.of(quiz));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        final Attempt[] saved = new Attempt[1];
        when(attemptRepository.saveAndFlush(any(Attempt.class))).thenAnswer(inv -> {
            Attempt a = inv.getArgument(0);
            a.setId(530L);
            a.getAnswers().get(0).setId(630L);
            saved[0] = a;
            return a;
        });
        when(microDefenseAiEvaluator.generatePrompt(any(), eq("A")))
                .thenReturn("Summarize your reasoning for Q1.");
        when(microDefenseRepository.saveAndFlush(any(MicroDefense.class))).thenAnswer(inv -> {
            MicroDefense md = inv.getArgument(0);
            md.setId(730L);
            return md;
        });

        AttemptResponse response = attemptService.submitAttempt(
                100L,
                new SubmitAttemptRequest(List.of(
                        new SubmitAttemptRequest.AnswerSubmission(200L, "A", null, 30, 0, 1)
                )),
                "alan@example.com"
        );

        // Persisted entity records FULLSCREEN_EXIT and flags attempt for Proctor
        assertEquals(TriageStatus.NEEDS_WATCHING, saved[0].getTriageStatus());
        assertEquals(1, saved[0].resolvedTotalFullscreenExits());
        assertTrue(saved[0].getAnswers().get(0).isFlagged());
        assertNotNull(saved[0].getAnswers().get(0).getFlagReason());
        assertTrue(saved[0].getAnswers().get(0).getFlagReason().contains("FULLSCREEN_EXIT"));

        // Test taker response redacts fullscreen exit counts & flags
        assertEquals(0, response.totalFullscreenExits());
        assertEquals(0, response.answers().get(0).fullscreenExits());
        assertFalse(response.answers().get(0).flagged());
        assertNull(response.answers().get(0).flagReason());
        assertEquals(1, response.microDefenses().size());
    }

    @Test
    @DisplayName("Proctor deleteAttempt wipes MicroDefense, ExamProgress, and Attempt while reopenAttempt preserves ExamProgress")
    void proctorDeleteWipesAllStudentExamDataWhileReopenPreservesProgress() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).firstName("Alan").lastName("Turing")
                .email("alan@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(100L).room(room).title("Midterm").published(true).allowRetake(false).build();
        Attempt attempt = Attempt.builder().id(555L).quiz(quiz).testTaker(taker).reopenAllowed(false).build();

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(attemptRepository.findById(555L)).thenReturn(Optional.of(attempt));
        when(attemptRepository.saveAndFlush(any(Attempt.class))).thenAnswer(inv -> inv.getArgument(0));
        when(microDefenseRepository.findByAttemptId(555L)).thenReturn(List.of());

        // Reopen must NOT delete saved exam progress
        attemptService.reopenAttempt(555L, new ReopenAttemptRequest(true), "proctor@example.com");
        verify(examProgressRepository, never()).deleteByQuizIdAndTestTakerId(any(), any());

        // Deleting the attempt wipes MicroDefenses, saved ExamProgress, and the Attempt itself
        attemptService.deleteAttempt(555L, "proctor@example.com");
        verify(microDefenseRepository).deleteByAttemptId(555L);
        verify(examProgressRepository).deleteByQuizIdAndTestTakerId(100L, 2L);
        verify(attemptRepository).delete(attempt);
    }

    @Test
    @DisplayName("Rejects duplicate questionId entries in submitAttempt to prevent score inflation")
    void rejectsDuplicateQuestionIdsInSubmitAttempt() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).email("alan@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(100L).room(room).title("OS Quiz").published(true).build();
        Question q1 = Question.builder().id(200L).questionOrder(1).questionText("Q1")
                .correctOption("A").expectedTimeSeconds(30).build();
        quiz.addQuestion(q1);

        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(taker));
        when(quizRepository.findById(100L)).thenReturn(Optional.of(quiz));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);

        SubmitAttemptRequest duplicateReq = new SubmitAttemptRequest(List.of(
                new SubmitAttemptRequest.AnswerSubmission(200L, "A", 20, 0),
                new SubmitAttemptRequest.AnswerSubmission(200L, "A", 20, 0)
        ));

        BadRequestException ex = assertThrows(
                BadRequestException.class,
                () -> attemptService.submitAttempt(100L, duplicateReq, "alan@example.com")
        );
        assertTrue(ex.getMessage().contains("Duplicate"));
        verify(attemptRepository, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("Consumes reopenAllowed on retake submission and locks quiz row to prevent infinite/concurrent retakes")
    void consumesReopenAllowedOnRetakeAndLocksQuizRow() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).firstName("Alan").lastName("Turing")
                .email("alan@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz singleAttemptQuiz = Quiz.builder()
                .id(100L).room(room).title("Midterm").published(true).allowRetake(false).build();
        Question q1 = Question.builder().id(200L).questionOrder(1).questionText("Q1")
                .correctOption("A").expectedTimeSeconds(30).build();
        singleAttemptQuiz.addQuestion(q1);

        Attempt priorReopened = Attempt.builder()
                .id(499L).quiz(singleAttemptQuiz).testTaker(taker).reopenAllowed(true).build();

        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(taker));
        when(quizRepository.findById(100L)).thenReturn(Optional.of(singleAttemptQuiz));
        when(quizRepository.findByIdForUpdate(100L)).thenReturn(Optional.of(singleAttemptQuiz));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        when(attemptRepository.existsByQuizIdAndTestTakerId(100L, 2L)).thenReturn(true);
        when(attemptRepository.findByQuizIdAndTestTakerIdAndReopenAllowedTrue(100L, 2L))
                .thenReturn(List.of(priorReopened))
                .thenReturn(List.of());
        when(attemptRepository.saveAndFlush(any(Attempt.class))).thenAnswer(inv -> {
            Attempt a = inv.getArgument(0);
            a.setId(501L);
            return a;
        });

        SubmitAttemptRequest req = new SubmitAttemptRequest(List.of(
                new SubmitAttemptRequest.AnswerSubmission(200L, "A", 25, 0)
        ));

        AttemptResponse retake = attemptService.submitAttempt(100L, req, "alan@example.com");
        assertEquals(501L, retake.id());
        assertFalse(priorReopened.isReopenAllowed());
        verify(quizRepository).findByIdForUpdate(100L);
        verify(attemptRepository).saveAll(List.of(priorReopened));

        // Second retake attempt without another proctor reopen must be blocked
        assertThrows(ConflictException.class, () -> attemptService.submitAttempt(100L, req, "alan@example.com"));
    }

    @Test
    @DisplayName("Flags timeSpentSeconds == 0 on correct MCQ and long Essay, and hides expectedTimeSeconds from test takers")
    void closesTelemetryBypassesAndHidesExpectedTimeFromTestTakers() {
        AnomalyEvaluator evaluator = new AnomalyEvaluator();

        Question mcq = Question.builder().id(1L).questionType(QuestionType.MULTIPLE_CHOICE)
                .expectedTimeSeconds(40).build();
        AnomalyEvaluator.AnomalyResult mcqZero = evaluator.evaluate(mcq, true, null, 0, 0, 0);
        assertTrue(mcqZero.flagged());
        assertTrue(mcqZero.flagReason().contains("SPEED_ANOMALY"));

        String longEssay = "word ".repeat(40).trim();
        Question essay = Question.builder().id(2L).questionType(QuestionType.ESSAY)
                .expectedTimeSeconds(120).build();
        AnomalyEvaluator.AnomalyResult essayZero = evaluator.evaluate(essay, false, longEssay, 0, 0, 0);
        assertTrue(essayZero.flagged());
        assertTrue(essayZero.flagReason().contains("SPEED_ANOMALY"));

        // QuizMapper hides expectedTimeSeconds for Test Takers (includeAnswers = false)
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(100L).room(room).title("Exam").published(true).build();
        quiz.addQuestion(mcq);

        QuizMapper mapper = new QuizMapper();
        QuizDetailResponse takerView = mapper.toDetail(quiz, false);
        QuizDetailResponse proctorView = mapper.toDetail(quiz, true);
        assertNull(takerView.questions().get(0).expectedTimeSeconds());
        assertEquals(40, proctorView.questions().get(0).expectedTimeSeconds());
    }

    @Test
    @DisplayName("Merges saved ExamProgress.timeSpentJson and enforces timeLimitMinutes server-side")
    void mergesSavedTimeSpentAndEnforcesServerTimeLimit() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).firstName("Alan").lastName("Turing")
                .email("alan@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(100L).room(room).title("Timed Exam")
                .published(true).timeLimitMinutes(10).build();
        Question q1 = Question.builder().id(200L).questionOrder(1).questionText("Q1")
                .correctOption("A").expectedTimeSeconds(40).build();
        quiz.addQuestion(q1);

        ExamProgress activeProgress = ExamProgress.builder()
                .quiz(quiz)
                .testTaker(taker)
                .startedAt(Instant.now().minusSeconds(120))
                .timeSpentJson("{\"200\":35}")
                .build();

        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(taker));
        when(quizRepository.findById(100L)).thenReturn(Optional.of(quiz));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        when(examProgressRepository.findByQuizIdAndTestTakerId(100L, 2L))
                .thenReturn(Optional.of(activeProgress));
        when(attemptRepository.saveAndFlush(any(Attempt.class))).thenAnswer(inv -> {
            Attempt a = inv.getArgument(0);
            a.setId(515L);
            return a;
        });

        // Client claims 5s, but saved progress recorded 35s -> merged value must be 35s
        AttemptResponse response = attemptService.submitAttempt(
                100L,
                new SubmitAttemptRequest(List.of(
                        new SubmitAttemptRequest.AnswerSubmission(200L, "A", 5, 0)
                )),
                "alan@example.com"
        );
        assertEquals(35, response.totalTimeSeconds());

        // Expired ExamProgress (started 20 minutes ago for a 10-minute exam) must be rejected
        ExamProgress expiredProgress = ExamProgress.builder()
                .quiz(quiz)
                .testTaker(taker)
                .startedAt(Instant.now().minusSeconds(20 * 60L))
                .build();
        when(examProgressRepository.findByQuizIdAndTestTakerId(100L, 2L))
                .thenReturn(Optional.of(expiredProgress));

        BadRequestException ex = assertThrows(
                BadRequestException.class,
                () -> attemptService.submitAttempt(
                        100L,
                        new SubmitAttemptRequest(List.of(
                                new SubmitAttemptRequest.AnswerSubmission(200L, "A", 20, 0)
                        )),
                        "alan@example.com"
                )
        );
        assertTrue(ex.getMessage().contains("time limit"));
    }

    @Test
    @DisplayName("Blocks KICKED or LEFT members from viewing, deleting, or submitting micro-defense on attempts")
    void blocksRemovedMembersFromAttemptEndpoints() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User kickedStudent = User.builder().id(2L).email("kicked@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(100L).room(room).title("Exam").published(true).allowRetake(true).build();
        Attempt attempt = Attempt.builder().id(500L).quiz(quiz).testTaker(kickedStudent).build();

        when(userRepository.findByEmail("kicked@example.com")).thenReturn(Optional.of(kickedStudent));
        when(attemptRepository.findById(500L)).thenReturn(Optional.of(attempt));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(false);

        assertThrows(ForbiddenException.class, () -> attemptService.getAttemptById(500L, "kicked@example.com"));
        assertThrows(ForbiddenException.class, () -> attemptService.deleteAttempt(500L, "kicked@example.com"));
        assertThrows(ForbiddenException.class, () -> attemptService.submitMicroDefense(
                500L, 700L, new SubmitMicroDefenseRequest("My reflection", 40), "kicked@example.com"
        ));
    }

    @Test
    @DisplayName("Blocks overwriting an already-submitted MicroDefense response")
    void blocksOverwritingSubmittedMicroDefense() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).email("alan@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(100L).room(room).title("Exam").published(true).build();
        Attempt attempt = Attempt.builder().id(500L).quiz(quiz).testTaker(taker).build();
        MicroDefense alreadySubmitted = MicroDefense.builder()
                .id(700L)
                .attempt(attempt)
                .reflectionPrompt("Explain A.")
                .reflectionText("Original answer")
                .submittedAt(Instant.now().minusSeconds(30))
                .build();

        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(taker));
        when(attemptRepository.findById(500L)).thenReturn(Optional.of(attempt));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        when(microDefenseRepository.findById(700L)).thenReturn(Optional.of(alreadySubmitted));

        assertThrows(ConflictException.class, () -> attemptService.submitMicroDefense(
                500L, 700L, new SubmitMicroDefenseRequest("Rewritten answer", 150), "alan@example.com"
        ));
        verify(microDefenseAiEvaluator, never()).analyzeReflection(any(), any(), any(), any(), anyInt(), anyInt());
    }
}
