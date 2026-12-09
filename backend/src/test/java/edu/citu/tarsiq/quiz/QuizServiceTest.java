package edu.citu.tarsiq.quiz;

import edu.citu.tarsiq.attempt.entity.Attempt;
import edu.citu.tarsiq.attempt.repository.AttemptRepository;
import edu.citu.tarsiq.attempt.repository.ExamProgressRepository;
import edu.citu.tarsiq.attempt.repository.MicroDefenseRepository;
import edu.citu.tarsiq.auth.UserAccountService;
import edu.citu.tarsiq.auth.entity.Role;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.auth.repository.UserRepository;
import edu.citu.tarsiq.common.exception.BadRequestException;
import edu.citu.tarsiq.common.exception.ForbiddenException;
import edu.citu.tarsiq.material.entity.Material;
import edu.citu.tarsiq.material.repository.MaterialRepository;
import edu.citu.tarsiq.material.storage.MaterialStorageService;
import edu.citu.tarsiq.quiz.dto.CreateManualQuizRequest;
import edu.citu.tarsiq.quiz.dto.DraftQuestionsResponse;
import edu.citu.tarsiq.quiz.dto.DraftRoomQuestionsRequest;
import edu.citu.tarsiq.quiz.dto.GenerateQuizRequest;
import edu.citu.tarsiq.quiz.dto.QuizDetailResponse;
import edu.citu.tarsiq.quiz.dto.QuizSummaryResponse;
import edu.citu.tarsiq.quiz.dto.UpdateQuizAccessRequest;
import edu.citu.tarsiq.quiz.dto.UpdateQuizRequest;
import edu.citu.tarsiq.quiz.entity.DifficultyLevel;
import edu.citu.tarsiq.quiz.entity.GroundingMode;
import edu.citu.tarsiq.quiz.entity.GroundingStatus;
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
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class QuizServiceTest {

    @Mock private QuizRepository quizRepository;
    @Mock private MaterialRepository materialRepository;
    @Mock private MaterialStorageService materialStorageService;
    @Mock private AttemptRepository attemptRepository;
    @Mock private MicroDefenseRepository microDefenseRepository;
    @Mock private ExamProgressRepository examProgressRepository;
    @Mock private RoomRepository roomRepository;
    @Mock private RoomMemberRepository roomMemberRepository;
    @Mock private UserRepository userRepository;
    @Mock private QuizAiGenerator quizAiGenerator;
    @Mock private QuizGroundingChecker quizGroundingChecker;

    private QuizService quizService;

    @BeforeEach
    void setUp() {
        quizService = new QuizService(
                quizRepository,
                materialRepository,
                materialStorageService,
                attemptRepository,
                microDefenseRepository,
                examProgressRepository,
                new UserAccountService(userRepository),
                new RoomAccessGuard(roomRepository, roomMemberRepository),
                quizAiGenerator,
                quizGroundingChecker,
                new QuizMapper()
        );
    }

    @Test
    @DisplayName("Room proctor generates and persists a quiz directly from material extracted text")
    void generatesQuizFromMaterial() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("Operating Systems").proctor(proctor).build();
        Material material = Material.builder()
                .id(20L)
                .room(room)
                .uploadedBy(proctor)
                .originalFilename("week1-processes.pdf")
                .extractedText("A process is a program in execution. Scheduling allocates CPU time.")
                .build();

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(materialRepository.findById(20L)).thenReturn(Optional.of(material));
        when(quizAiGenerator.generateQuiz(
                eq("week1-processes.pdf"),
                eq(material.getExtractedText()),
                eq(5),
                eq(DifficultyLevel.MEDIUM)
        )).thenReturn(new QuizAiGenerator.GeneratedQuizDraft(
                "Processes & Scheduling",
                "Covers basics of OS processes.",
                List.of(new QuizAiGenerator.GeneratedQuestionDraft(
                        "What is a process?",
                        "A program in execution",
                        "A static file on disk",
                        "A hardware register",
                        "A network socket",
                        "A",
                        "The material defines a process as a program in execution.",
                        DifficultyLevel.EASY,
                        25
                ))
        ));

        when(quizRepository.saveAndFlush(any(Quiz.class))).thenAnswer(invocation -> {
            Quiz q = invocation.getArgument(0);
            q.setId(100L);
            q.getQuestions().get(0).setId(200L);
            return q;
        });

        QuizDetailResponse response = quizService.generateQuizFromMaterial(
                20L,
                new GenerateQuizRequest(null, 5, DifficultyLevel.MEDIUM, 15, true),
                "proctor@example.com"
        );

        assertEquals(100L, response.id());
        assertEquals(10L, response.roomId());
        assertEquals("Processes & Scheduling", response.title());
        assertEquals(15, response.timeLimitMinutes());
        assertTrue(response.published());
        assertEquals(1, response.questions().size());
        assertEquals("A", response.questions().get(0).correctOption());
        assertEquals(25, response.questions().get(0).expectedTimeSeconds());
    }

    @Test
    @DisplayName("Rejects quiz generation when material has no extracted text")
    void rejectsBlankExtractedText() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Material material = Material.builder()
                .id(20L)
                .room(room)
                .uploadedBy(proctor)
                .originalFilename("empty.pdf")
                .extractedText("   ")
                .build();

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(materialRepository.findById(20L)).thenReturn(Optional.of(material));

        assertThrows(BadRequestException.class, () ->
                quizService.generateQuizFromMaterial(20L, null, "proctor@example.com"));

        verifyNoInteractions(quizAiGenerator);
    }

    @Test
    @DisplayName("Hides answer keys when a joined test taker views a published quiz")
    void hidesAnswersForTestTaker() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User testTaker = User.builder().id(2L).email("taker@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Material material = Material.builder().id(20L).room(room).originalFilename("notes.txt").build();
        Quiz quiz = Quiz.builder()
                .id(100L)
                .room(room)
                .material(material)
                .createdBy(proctor)
                .title("Quiz 1")
                .published(true)
                .build();
        quiz.addQuestion(Question.builder()
                .id(200L)
                .questionOrder(1)
                .questionText("Q1")
                .optionA("A1")
                .optionB("B1")
                .optionC("C1")
                .optionD("D1")
                .correctOption("B")
                .explanation("Because B.")
                .difficulty(DifficultyLevel.MEDIUM)
                .build());

        when(userRepository.findByEmail("taker@example.com")).thenReturn(Optional.of(testTaker));
        when(quizRepository.findById(100L)).thenReturn(Optional.of(quiz));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);

        QuizDetailResponse response = quizService.getQuizById(100L, "taker@example.com");

        assertEquals(1, response.questions().size());
        assertNull(response.questions().get(0).correctOption());
        assertNull(response.questions().get(0).explanation());
    }

    @Test
    @DisplayName("Blocks test takers from viewing unpublished quizzes")
    void blocksTestTakerFromUnpublishedQuiz() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User testTaker = User.builder().id(2L).email("taker@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(100L).room(room).createdBy(proctor).published(false).build();

        when(userRepository.findByEmail("taker@example.com")).thenReturn(Optional.of(testTaker));
        when(quizRepository.findById(100L)).thenReturn(Optional.of(quiz));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);

        assertThrows(ForbiddenException.class, () ->
                quizService.getQuizById(100L, "taker@example.com"));
    }

    @Test
    @DisplayName("Room proctor creates a standalone manual quiz without requiring a material")
    void createsStandaloneManualQuiz() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("Operating Systems").proctor(proctor).build();

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));
        when(quizRepository.saveAndFlush(any(Quiz.class))).thenAnswer(invocation -> {
            Quiz q = invocation.getArgument(0);
            q.setId(301L);
            q.getQuestions().get(0).setId(401L);
            return q;
        });

        CreateManualQuizRequest request = new CreateManualQuizRequest(
                "Manual Midterm",
                "Closed-book manual exam",
                null,
                DifficultyLevel.HARD,
                30,
                true,
                List.of(new UpdateQuizRequest.QuestionUpdateItem(
                        "Which scheduler selects among ready processes in memory?",
                        "Short-term scheduler",
                        "Long-term scheduler",
                        "Disk scheduler",
                        "Swapper",
                        "a",
                        "CPU (short-term) scheduler picks from the ready queue.",
                        DifficultyLevel.HARD,
                        45
                ))
        );

        QuizDetailResponse response = quizService.createManualQuiz(10L, request, "proctor@example.com");

        assertEquals(301L, response.id());
        assertNull(response.materialId());
        assertEquals(GroundingMode.UNGROUNDED, response.groundingMode());
        assertEquals("Not grounded in room materials", response.materialFilename());
        assertEquals("Manual Midterm", response.title());
        assertEquals(30, response.timeLimitMinutes());
        assertTrue(response.published());
        assertEquals(1, response.questions().size());
        assertEquals("A", response.questions().get(0).correctOption());
        verifyNoInteractions(quizAiGenerator);
    }

    @Test
    @DisplayName("Non-proctor cannot create a manual quiz in the room")
    void rejectsNonProctorManualQuizCreation() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).email("taker@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();

        when(userRepository.findByEmail("taker@example.com")).thenReturn(Optional.of(taker));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));

        CreateManualQuizRequest request = new CreateManualQuizRequest(
                "Unauthorized Quiz",
                null,
                null,
                DifficultyLevel.EASY,
                15,
                false,
                List.of(new UpdateQuizRequest.QuestionUpdateItem(
                        "Q1?", "A", "B", "C", "D", "A", null, DifficultyLevel.EASY, 20
                ))
        );

        assertThrows(ForbiddenException.class, () ->
                quizService.createManualQuiz(10L, request, "taker@example.com"));
        verify(quizRepository, never()).saveAndFlush(any(Quiz.class));
    }

    @Test
    @DisplayName("Proctor can toggle allowRetake and update or clear exam deadline")
    void proctorUpdatesQuizAccessRetakeAndDeadline() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(100L).room(room).title("Midterm").published(true).allowRetake(false).build();
        Instant deadline = Instant.parse("2026-12-01T15:00:00Z");

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(quizRepository.findById(100L)).thenReturn(Optional.of(quiz));
        when(quizRepository.saveAndFlush(any(Quiz.class))).thenAnswer(inv -> inv.getArgument(0));

        QuizSummaryResponse reopened = quizService.updateQuizAccess(
                100L,
                new UpdateQuizAccessRequest(true, deadline, false),
                "proctor@example.com"
        );

        assertTrue(reopened.allowRetake());
        assertEquals(deadline, reopened.deadlineAt());

        QuizSummaryResponse lockedNoDeadline = quizService.updateQuizAccess(
                100L,
                new UpdateQuizAccessRequest(false, null, true),
                "proctor@example.com"
        );

        assertFalse(lockedNoDeadline.allowRetake());
        assertNull(lockedNoDeadline.deadlineAt());
    }

    @Test
    @DisplayName("Creates manual exam with MCQ, Identification (multiple accepted answers), and Essay, while hiding answer keys from test takers")
    void createsMixedTypeManualQuizAndHidesKeysFromTestTakers() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).email("taker@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();

        final Quiz[] persisted = new Quiz[1];
        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(userRepository.findByEmail("taker@example.com")).thenReturn(Optional.of(taker));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));
        when(quizRepository.saveAndFlush(any(Quiz.class))).thenAnswer(inv -> {
            Quiz q = inv.getArgument(0);
            q.setId(305L);
            long qId = 400L;
            for (Question item : q.getQuestions()) {
                item.setId(++qId);
            }
            persisted[0] = q;
            return q;
        });

        CreateManualQuizRequest request = new CreateManualQuizRequest(
                "Mixed Format Midterm",
                null,
                null,
                DifficultyLevel.MEDIUM,
                45,
                true,
                false,
                null,
                List.of(
                        new UpdateQuizRequest.QuestionUpdateItem(
                                QuestionType.MULTIPLE_CHOICE,
                                "Which structure is FIFO?",
                                "Queue", "Stack", "Heap", "Tree", "A",
                                null, false, null, "Queues are FIFO.", DifficultyLevel.EASY, 25
                        ),
                        new UpdateQuizRequest.QuestionUpdateItem(
                                QuestionType.IDENTIFICATION,
                                "What component executes machine instructions?",
                                null, null, null, null, null,
                                List.of("CPU", "Central Processing Unit"),
                                false,
                                null,
                                "Accepts abbreviation or full term.",
                                DifficultyLevel.MEDIUM,
                                35
                        ),
                        new UpdateQuizRequest.QuestionUpdateItem(
                                QuestionType.ESSAY,
                                "Explain the difference between paging and segmentation.",
                                null, null, null, null, null,
                                null,
                                false,
                                "Must contrast fixed-size frames vs logical variable-size segments.",
                                null,
                                DifficultyLevel.HARD,
                                180
                        )
                )
        );

        QuizDetailResponse proctorView = quizService.createManualQuiz(10L, request, "proctor@example.com");
        assertEquals(3, proctorView.questions().size());
        assertEquals(QuestionType.MULTIPLE_CHOICE, proctorView.questions().get(0).questionType());
        assertEquals(QuestionType.IDENTIFICATION, proctorView.questions().get(1).questionType());
        assertEquals(List.of("CPU", "Central Processing Unit"), proctorView.questions().get(1).acceptedAnswers());
        assertEquals(QuestionType.ESSAY, proctorView.questions().get(2).questionType());
        assertEquals("Must contrast fixed-size frames vs logical variable-size segments.",
                proctorView.questions().get(2).referenceAnswer());

        when(quizRepository.findById(305L)).thenReturn(Optional.of(persisted[0]));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);

        QuizDetailResponse takerView = quizService.getQuizById(305L, "taker@example.com");
        assertEquals(QuestionType.IDENTIFICATION, takerView.questions().get(1).questionType());
        assertNull(takerView.questions().get(0).correctOption());
        assertNull(takerView.questions().get(1).acceptedAnswers());
        assertNull(takerView.questions().get(2).referenceAnswer());
        assertNull(takerView.questions().get(1).explanation());
    }

    @Test
    @DisplayName("Rejects Identification question with no non-blank accepted answers")
    void rejectsIdentificationWithoutAcceptedAnswers() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));

        CreateManualQuizRequest invalidRequest = new CreateManualQuizRequest(
                "Invalid Identification Quiz",
                null, null, DifficultyLevel.MEDIUM, 20, false, false, null,
                List.of(new UpdateQuizRequest.QuestionUpdateItem(
                        QuestionType.IDENTIFICATION,
                        "Define semaphore.",
                        null, null, null, null, null,
                        List.of("   ", ""),
                        false, null, null, DifficultyLevel.MEDIUM, 35
                ))
        );

        assertThrows(BadRequestException.class, () ->
                quizService.createManualQuiz(10L, invalidRequest, "proctor@example.com"));
        verify(quizRepository, never()).saveAndFlush(any(Quiz.class));
    }

    @Test
    @DisplayName("Ignores manual GroundingMode overrides, enforces max 3 materials, and lets AI determine grounding on publish")
    void enforcesGroundedReferenceMaterialsSelection() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Material m1 = Material.builder().id(20L).room(room).originalFilename("week1.pdf").extractedText("CPU scheduling").build();
        Material m2 = Material.builder().id(21L).room(room).originalFilename("week2.pdf").extractedText("Memory paging").build();

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));
        when(materialRepository.findById(20L)).thenReturn(Optional.of(m1));
        when(materialRepository.findById(21L)).thenReturn(Optional.of(m2));
        when(quizRepository.saveAndFlush(any(Quiz.class))).thenAnswer(inv -> {
            Quiz q = inv.getArgument(0);
            q.setId(320L);
            return q;
        });

        // Client claiming GROUNDED with no materials is ignored -> remains UNGROUNDED
        CreateManualQuizRequest claimedGroundedWithoutRefs = new CreateManualQuizRequest(
                "Missing Materials",
                null, null, GroundingMode.GROUNDED, List.of(),
                DifficultyLevel.MEDIUM, 20, false, false, null,
                List.of(new UpdateQuizRequest.QuestionUpdateItem("Q1?", "A", "B", "C", "D", "A", null, DifficultyLevel.EASY, 20))
        );
        QuizDetailResponse ungroundedDraft = quizService.createManualQuiz(10L, claimedGroundedWithoutRefs, "proctor@example.com");
        assertEquals(GroundingMode.UNGROUNDED, ungroundedDraft.groundingMode());

        // > 3 materials rejected
        CreateManualQuizRequest tooManyRefs = new CreateManualQuizRequest(
                "Too Many Materials",
                null, null, null, List.of(20L, 21L, 22L, 23L),
                DifficultyLevel.MEDIUM, 20, false, false, null,
                List.of(new UpdateQuizRequest.QuestionUpdateItem("Q1?", "A", "B", "C", "D", "A", null, DifficultyLevel.EASY, 20))
        );
        assertThrows(BadRequestException.class, () ->
                quizService.createManualQuiz(10L, tooManyRefs, "proctor@example.com"));

        // Publish immediately with 2 materials runs AI grounding checker -> AI sets GROUNDED
        when(quizGroundingChecker.verifyQuestions(anyList(), anyList(), anyList()))
                .thenReturn(java.util.Map.of(0, new QuizGroundingChecker.QuestionGroundingResult(
                        GroundingStatus.GROUNDED, "Covered in week1.pdf"
                )));
        CreateManualQuizRequest groundedMulti = new CreateManualQuizRequest(
                "Grounded Multi-Ref Exam",
                null, null, null, List.of(20L, 21L),
                DifficultyLevel.MEDIUM, 20, true, false, null,
                List.of(new UpdateQuizRequest.QuestionUpdateItem("Q1?", "A", "B", "C", "D", "A", null, DifficultyLevel.EASY, 20))
        );
        QuizDetailResponse saved = quizService.createManualQuiz(10L, groundedMulti, "proctor@example.com");

        assertEquals(GroundingMode.GROUNDED, saved.groundingMode());
        assertEquals(2, saved.referenceMaterials().size());
        assertEquals("week1.pdf (+1 more)", saved.materialFilename());
    }

    @Test
    @DisplayName("Proctor deletes a published or draft exam and cascades micro-defenses, attempts, and saved progress")
    void proctorDeletesQuizAndCascadesDependencies() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).email("taker@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("Operating Systems").proctor(proctor).build();
        Quiz quiz = Quiz.builder().id(350L).room(room).title("Midterm").published(true).build();
        Attempt attempt = Attempt.builder().id(701L).quiz(quiz).testTaker(taker).build();

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(userRepository.findByEmail("taker@example.com")).thenReturn(Optional.of(taker));
        when(quizRepository.findById(350L)).thenReturn(Optional.of(quiz));
        when(attemptRepository.findByQuizIdOrderBySubmittedAtDesc(350L)).thenReturn(List.of(attempt));

        // Non-proctor is rejected
        assertThrows(ForbiddenException.class, () -> quizService.deleteQuiz(350L, "taker@example.com"));
        verify(quizRepository, never()).delete(any());

        // Proctor deletes quiz cleanly in FK-safe order
        quizService.deleteQuiz(350L, "proctor@example.com");
        verify(microDefenseRepository).deleteByAttemptIdIn(List.of(701L));
        verify(attemptRepository).deleteAll(List.of(attempt));
        verify(examProgressRepository).deleteByQuizId(350L);
        verify(quizRepository).delete(quiz);
    }

    @Test
    @DisplayName("Drafts AI questions directly from an image-only PDF via multimodal attachment without creating a quiz row")
    void draftsQuestionsFromImageOnlyPdfWithoutCreatingQuiz() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("Operating Systems").proctor(proctor).build();
        Material scannedPdf = Material.builder()
                .id(44L).room(room).originalFilename("diagrams.pdf")
                .contentType("application/pdf").storageKey("diagrams.pdf")
                .extractedText("")
                .build();

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(materialRepository.findById(44L)).thenReturn(Optional.of(scannedPdf));
        when(materialStorageService.load("diagrams.pdf"))
                .thenReturn(new org.springframework.core.io.ByteArrayResource("%PDF-1.7-image".getBytes()));
        when(quizAiGenerator.generateTypedQuestions(
                eq("diagrams.pdf"), eq(""), anyList(), eq(QuestionType.MULTIPLE_CHOICE), eq(3), eq(DifficultyLevel.MEDIUM)
        )).thenReturn(new QuizAiGenerator.DraftedQuestionsResult(
                "Diagram Quiz",
                "Based on uploaded diagrams.",
                List.of(new QuizAiGenerator.DraftedQuestionItem(
                        QuestionType.MULTIPLE_CHOICE,
                        "What does the state diagram show?", "Ready", "Blocked", "Running", "New",
                        "A", null, false, null, "From slide 1", DifficultyLevel.MEDIUM, 30
                ))
        ));

        DraftQuestionsResponse response = quizService.draftQuestionsFromMaterial(
                44L,
                new GenerateQuizRequest(null, 3, DifficultyLevel.MEDIUM, null, null),
                "proctor@example.com"
        );

        assertEquals("Diagram Quiz", response.suggestedTitle());
        assertEquals(1, response.questions().size());
        verify(quizRepository, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("Rejects more than 3 materials for multi-material AI drafting and enforces AI grounding gate before publishing")
    void enforcesMaxThreeMaterialsAndGroundingPublishGate() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("Operating Systems").proctor(proctor).build();
        Material m1 = Material.builder().id(20L).room(room).originalFilename("week1.pdf").extractedText("Semaphores").build();
        Quiz quiz = Quiz.builder()
                .id(400L).room(room).title("Grounded Midterm")
                .groundingMode(GroundingMode.GROUNDED)
                .material(m1)
                .referenceMaterials(new java.util.ArrayList<>(List.of(m1)))
                .published(false)
                .build();
        quiz.addQuestion(Question.builder()
                .id(1L).questionOrder(1).questionType(QuestionType.MULTIPLE_CHOICE)
                .questionText("Off-topic question about botany?").optionA("A").optionB("B").optionC("C").optionD("D")
                .correctOption("A").build());

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));
        when(quizRepository.findById(400L)).thenReturn(Optional.of(quiz));
        when(quizRepository.saveAndFlush(any(Quiz.class))).thenAnswer(inv -> inv.getArgument(0));

        // > 3 materials rejected
        assertThrows(BadRequestException.class, () ->
                quizService.draftQuestionsFromRoomMaterials(
                        10L,
                        new DraftRoomQuestionsRequest(List.of(1L, 2L, 3L, 4L), QuestionType.ESSAY, 2, DifficultyLevel.MEDIUM),
                        "proctor@example.com"
                ));

        // AI Grounding check flags Q0 as UNGROUNDED -> publishes automatically as UNGROUNDED (AI verdict overrides)
        when(quizGroundingChecker.verifyQuestions(anyList(), anyList(), anyList()))
                .thenReturn(java.util.Map.of(0, new QuizGroundingChecker.QuestionGroundingResult(
                        GroundingStatus.UNGROUNDED, "Not covered in week1.pdf"
                )));
        QuizSummaryResponse ungroundedPublished = quizService.setPublished(400L, true, "proctor@example.com");
        assertTrue(ungroundedPublished.published());
        assertEquals(GroundingMode.UNGROUNDED, ungroundedPublished.groundingMode());
        assertEquals(GroundingStatus.UNGROUNDED, quiz.getQuestions().get(0).resolvedGroundingStatus());

        // Once fixed & re-checked as GROUNDED -> AI upgrades verdict to GROUNDED
        when(quizGroundingChecker.verifyQuestions(anyList(), anyList(), anyList()))
                .thenReturn(java.util.Map.of(0, new QuizGroundingChecker.QuestionGroundingResult(
                        GroundingStatus.GROUNDED, "Covered in week1.pdf"
                )));
        QuizDetailResponse rechecked = quizService.checkQuizGrounding(400L, "proctor@example.com");
        assertEquals(GroundingMode.GROUNDED, rechecked.groundingMode());
        QuizSummaryResponse published = quizService.setPublished(400L, true, "proctor@example.com");
        assertTrue(published.published());
        assertEquals(GroundingMode.GROUNDED, published.groundingMode());
    }

    @Test
    @DisplayName("Updating a published quiz preserves Question IDs in-place, re-runs AI grounding, and blocks removing questions when attempts exist")
    void updateQuizPreservesQuestionIdsAndRerunsGroundingWhenPublished() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("Operating Systems").proctor(proctor).build();
        Material m1 = Material.builder().id(20L).room(room).originalFilename("week1.pdf").extractedText("Mutexes").build();
        Quiz quiz = Quiz.builder()
                .id(401L).room(room).title("Live Exam")
                .difficulty(DifficultyLevel.MEDIUM)
                .groundingMode(GroundingMode.GROUNDED)
                .material(m1)
                .referenceMaterials(new java.util.ArrayList<>(List.of(m1)))
                .published(true)
                .build();
        Question existingQ1 = Question.builder()
                .id(901L).questionOrder(1).questionType(QuestionType.MULTIPLE_CHOICE)
                .questionText("Old Q1").optionA("A").optionB("B").optionC("C").optionD("D")
                .correctOption("A").build();
        Question existingQ2 = Question.builder()
                .id(902L).questionOrder(2).questionType(QuestionType.MULTIPLE_CHOICE)
                .questionText("Old Q2").optionA("A").optionB("B").optionC("C").optionD("D")
                .correctOption("B").build();
        quiz.addQuestion(existingQ1);
        quiz.addQuestion(existingQ2);

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(quizRepository.findById(401L)).thenReturn(Optional.of(quiz));
        when(materialRepository.findById(20L)).thenReturn(Optional.of(m1));
        when(quizRepository.saveAndFlush(any(Quiz.class))).thenAnswer(inv -> inv.getArgument(0));
        when(quizGroundingChecker.verifyQuestions(anyList(), anyList(), anyList()))
                .thenReturn(java.util.Map.of(
                        0, new QuizGroundingChecker.QuestionGroundingResult(GroundingStatus.GROUNDED, "Verified"),
                        1, new QuizGroundingChecker.QuestionGroundingResult(GroundingStatus.GROUNDED, "Verified")
                ));

        UpdateQuizRequest editReq = new UpdateQuizRequest(
                "Live Exam (Typo Fixed)",
                "Updated",
                DifficultyLevel.MEDIUM,
                null,
                List.of(20L),
                30,
                false,
                null,
                List.of(
                        new UpdateQuizRequest.QuestionUpdateItem(
                                QuestionType.MULTIPLE_CHOICE, "Updated Q1", "A", "B", "C", "D", "A",
                                null, false, null, "Exp", DifficultyLevel.MEDIUM, 30, 901L
                        ),
                        new UpdateQuizRequest.QuestionUpdateItem(
                                QuestionType.MULTIPLE_CHOICE, "Updated Q2", "A", "B", "C", "D", "C",
                                null, false, null, "Exp", DifficultyLevel.MEDIUM, 30, 902L
                        )
                )
        );

        QuizDetailResponse updated = quizService.updateQuiz(401L, editReq, "proctor@example.com");

        assertEquals(2, updated.questions().size());
        assertEquals(901L, updated.questions().get(0).id());
        assertEquals("Updated Q1", updated.questions().get(0).questionText());
        assertEquals(902L, updated.questions().get(1).id());
        assertEquals(GroundingMode.GROUNDED, updated.groundingMode());
        verify(quizGroundingChecker).verifyQuestions(anyList(), anyList(), anyList());

        // Attempting to remove Q2 when submissions exist must throw BadRequestException (400), not FK 500
        when(attemptRepository.existsByQuizId(401L)).thenReturn(true);
        UpdateQuizRequest shrinkReq = new UpdateQuizRequest(
                "Live Exam",
                null,
                DifficultyLevel.MEDIUM,
                null,
                List.of(20L),
                30,
                false,
                null,
                List.of(
                        new UpdateQuizRequest.QuestionUpdateItem(
                                QuestionType.MULTIPLE_CHOICE, "Updated Q1", "A", "B", "C", "D", "A",
                                null, false, null, null, DifficultyLevel.MEDIUM, 30, 901L
                        )
                )
        );

        assertThrows(BadRequestException.class, () ->
                quizService.updateQuiz(401L, shrinkReq, "proctor@example.com"));
    }
}
