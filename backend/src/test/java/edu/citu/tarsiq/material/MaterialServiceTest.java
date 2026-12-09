package edu.citu.tarsiq.material;

import edu.citu.tarsiq.auth.UserAccountService;
import edu.citu.tarsiq.auth.entity.Role;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.auth.repository.UserRepository;
import edu.citu.tarsiq.common.exception.BadRequestException;
import edu.citu.tarsiq.common.exception.ForbiddenException;
import edu.citu.tarsiq.common.exception.ResourceNotFoundException;
import edu.citu.tarsiq.material.dto.EditStudyGuideRequest;
import edu.citu.tarsiq.material.dto.GenerateStudyGuideRequest;
import edu.citu.tarsiq.material.dto.StudyGuideResponse;
import edu.citu.tarsiq.material.entity.Material;
import edu.citu.tarsiq.material.entity.MaterialStatus;
import edu.citu.tarsiq.material.entity.StudyGuide;
import edu.citu.tarsiq.material.repository.MaterialRepository;
import edu.citu.tarsiq.material.repository.StudyGuideRepository;
import edu.citu.tarsiq.material.storage.MaterialStorageService;
import edu.citu.tarsiq.material.storage.StoredMaterial;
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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MaterialServiceTest {

    @Mock private RoomRepository roomRepository;
    @Mock private RoomMemberRepository roomMemberRepository;
    @Mock private UserRepository userRepository;
    @Mock private MaterialRepository materialRepository;
    @Mock private StudyGuideRepository studyGuideRepository;
    @Mock private QuizRepository quizRepository;
    @Mock private MaterialStorageService storageService;
    @Mock private DocumentExtractionService documentExtractionService;
    @Mock private StudyGuideAiGenerator studyGuideAiGenerator;

    private MaterialService materialService;

    @BeforeEach
    void setUp() {
        materialService = new MaterialService(
                new UserAccountService(userRepository),
                new RoomAccessGuard(roomRepository, roomMemberRepository),
                materialRepository,
                studyGuideRepository,
                quizRepository,
                storageService,
                documentExtractionService,
                new MaterialMapper(),
                studyGuideAiGenerator
        );
    }

    @Test
    @DisplayName("Room proctor successfully uploads material and extracts text directly")
    void uploadsMaterial() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS Room").proctor(proctor).build();

        MockMultipartFile file = new MockMultipartFile(
                "file", "lesson.pdf", "application/pdf", "%PDF-test".getBytes()
        );
        StoredMaterial stored = new StoredMaterial(
                "123e4567-e89b-12d3-a456-426614174000.pdf",
                "lesson.pdf", "application/pdf", file.getSize(), Instant.now()
        );

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));
        when(storageService.store(file)).thenReturn(stored);
        when(documentExtractionService.extractText(any(Material.class)))
                .thenReturn("Sample extracted lecture content.");
        when(materialRepository.saveAndFlush(any(Material.class))).thenAnswer(invocation -> {
            Material material = invocation.getArgument(0);
            material.setId(20L);
            return material;
        });

        var response = materialService.uploadMaterial(10L, file, "proctor@example.com");

        assertEquals(20L, response.id());
        assertEquals(10L, response.roomId());
        assertEquals("lesson.pdf", response.originalFilename());
        assertEquals(MaterialStatus.COMPLETED, response.status());
        assertEquals("Sample extracted lecture content.".length(), response.extractedTextLength());

        verify(materialRepository).saveAndFlush(argThat(material ->
                material.getStatus() == MaterialStatus.COMPLETED
                        && "Sample extracted lecture content.".equals(material.getExtractedText())
                        && material.getUploadedBy().getId().equals(1L)
                        && material.getRoom().getId().equals(10L)
        ));
        verify(storageService, never()).delete(anyString());
    }

    @Test
    @DisplayName("Rejects uploads from users who are not the room proctor")
    void rejectsNonProctorUpload() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User testTaker = User.builder().id(2L).email("taker@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS Room").proctor(proctor).build();

        when(userRepository.findByEmail("taker@example.com")).thenReturn(Optional.of(testTaker));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));

        assertThrows(ForbiddenException.class, () -> materialService.uploadMaterial(
                10L, mock(MultipartFile.class), "taker@example.com"
        ));

        verify(storageService, never()).store(any());
        verify(materialRepository, never()).saveAndFlush(any(Material.class));
    }

    @Test
    @DisplayName("Rejects upload when room does not exist")
    void rejectsUploadToMissingRoom() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(roomRepository.findById(10L)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> materialService.uploadMaterial(
                10L, mock(MultipartFile.class), "proctor@example.com"
        ));
    }

    @Test
    @DisplayName("Keeps stored file when best-effort text extraction fails for picture-heavy PDF")
    void keepsStoredFileWhenExtractionFailsForImageHeavyPdf() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS Room").proctor(proctor).build();
        MockMultipartFile file = new MockMultipartFile(
                "file", "scanned-slides.pdf", "application/pdf", "%PDF-test".getBytes()
        );
        StoredMaterial stored = new StoredMaterial(
                "123e4567-e89b-12d3-a456-426614174000.pdf",
                "scanned-slides.pdf", "application/pdf", file.getSize(), Instant.now()
        );

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));
        when(storageService.store(file)).thenReturn(stored);
        when(documentExtractionService.extractText(any(Material.class)))
                .thenThrow(new IllegalStateException("No readable text"));
        when(materialRepository.saveAndFlush(any(Material.class))).thenAnswer(invocation -> {
            Material material = invocation.getArgument(0);
            material.setId(25L);
            return material;
        });

        var response = materialService.uploadMaterial(10L, file, "proctor@example.com");

        assertEquals(25L, response.id());
        assertEquals(MaterialStatus.COMPLETED, response.status());
        assertEquals(0, response.extractedTextLength());
        verify(storageService, never()).delete(anyString());
        verify(materialRepository).saveAndFlush(any(Material.class));
    }

    @Test
    @DisplayName("Room test taker generates a study guide from room materials and cross-room materials are rejected")
    void generatesStudyGuideForRoomParticipantAndRejectsCrossRoomMaterials() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).email("taker@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS Room").proctor(proctor).build();
        Room otherRoom = Room.builder().id(99L).title("Other Room").proctor(proctor).build();

        Material m1 = Material.builder()
                .id(20L).room(room).originalFilename("deadlocks.pdf")
                .extractedText("Deadlock occurs when processes hold resources and wait circularly.")
                .status(MaterialStatus.COMPLETED).build();
        Material foreignMaterial = Material.builder()
                .id(999L).room(otherRoom).originalFilename("secret.pdf")
                .extractedText("Secret content").status(MaterialStatus.COMPLETED).build();

        StudyGuideResponse expected = new StudyGuideResponse(
                "Deadlock Study Guide",
                "Overview of deadlock conditions.",
                List.of(new StudyGuideResponse.ConceptItem("Circular Wait", "Cycle of waiting processes.")),
                List.of("Memorize Coffman conditions"),
                List.of(new StudyGuideResponse.PracticePrompt("What breaks circular wait?", "Ordering", "Impose resource ordering.")),
                List.of("deadlocks.pdf"),
                "EXAM_PREP",
                Instant.now()
        );

        when(userRepository.findByEmail("taker@example.com")).thenReturn(Optional.of(taker));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        when(materialRepository.findById(20L)).thenReturn(Optional.of(m1));
        when(materialRepository.findById(999L)).thenReturn(Optional.of(foreignMaterial));
        when(studyGuideAiGenerator.generateStudyGuide(eq("OS Room"), eq(List.of(m1)), eq("Deadlocks"), eq("EXAM_PREP")))
                .thenReturn(expected);
        when(studyGuideRepository.saveAndFlush(any(StudyGuide.class))).thenAnswer(inv -> {
            StudyGuide sg = inv.getArgument(0);
            sg.setId(501L);
            return sg;
        });

        StudyGuideResponse actual = materialService.generateStudyGuide(
                10L,
                new GenerateStudyGuideRequest(List.of(20L), "Deadlocks", "EXAM_PREP"),
                "taker@example.com"
        );

        assertEquals(501L, actual.id());
        assertEquals("Deadlock Study Guide", actual.title());
        assertEquals(1, actual.keyConcepts().size());
        verify(studyGuideRepository).saveAndFlush(any(StudyGuide.class));

        // Cross-room material ID is rejected
        assertThrows(BadRequestException.class, () ->
                materialService.generateStudyGuide(
                        10L,
                        new GenerateStudyGuideRequest(List.of(999L), null, "CONCISE"),
                        "taker@example.com"
                ));
    }

    @Test
    @DisplayName("Proctor deletes room material, detaches quiz references, and removes stored file")
    void proctorDeletesMaterialAndDetachesFromQuizzes() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).email("taker@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS Room").proctor(proctor).build();
        Material mat = Material.builder()
                .id(30L).room(room).originalFilename("slides.pdf").storageKey("abc.pdf")
                .status(MaterialStatus.COMPLETED).build();
        Quiz quiz = Quiz.builder()
                .id(100L).room(room).material(mat)
                .referenceMaterials(new java.util.ArrayList<>(List.of(mat)))
                .build();

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(userRepository.findByEmail("taker@example.com")).thenReturn(Optional.of(taker));
        when(materialRepository.findById(30L)).thenReturn(Optional.of(mat));
        when(quizRepository.findByRoomIdOrderByCreatedAtDesc(10L)).thenReturn(List.of(quiz));

        assertThrows(ForbiddenException.class, () -> materialService.deleteMaterial(30L, "taker@example.com"));
        verify(materialRepository, never()).delete(any());

        materialService.deleteMaterial(30L, "proctor@example.com");

        assertNull(quiz.getMaterial());
        assertTrue(quiz.getReferenceMaterials().isEmpty());
        verify(quizRepository).saveAndFlush(quiz);
        verify(materialRepository).delete(mat);
        verify(storageService).delete("abc.pdf");
    }

    @Test
    @DisplayName("Owner lists, AI-edits, and deletes saved study guides while other users are forbidden")
    void listsAiEditsAndDeletesStudyGuidesOwnerOnly() {
        User proctor = User.builder().id(1L).email("proctor@example.com").role(Role.USER).build();
        User owner = User.builder().id(2L).email("owner@example.com").role(Role.USER).build();
        User other = User.builder().id(3L).email("other@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("OS Room").proctor(proctor).build();

        StudyGuide savedEntity = StudyGuide.builder()
                .id(77L)
                .room(room)
                .owner(owner)
                .title("Deadlocks Guide")
                .overview("Original overview.")
                .style("EXAM_PREP")
                .contentJson("{\"keyConcepts\":[],\"studyChecklist\":[\"Item 1\"],\"practicePrompts\":[],\"sourceMaterials\":[\"notes.pdf\"],\"sourceMaterialIds\":[]}")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        when(userRepository.findByEmail("owner@example.com")).thenReturn(Optional.of(owner));
        when(userRepository.findByEmail("other@example.com")).thenReturn(Optional.of(other));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);
        when(studyGuideRepository.findByRoomIdAndOwnerIdOrderByUpdatedAtDesc(10L, 2L)).thenReturn(List.of(savedEntity));
        when(studyGuideRepository.findById(77L)).thenReturn(Optional.of(savedEntity));
        when(materialRepository.findByRoomIdOrderByCreatedAtDesc(10L)).thenReturn(List.of());
        when(studyGuideRepository.saveAndFlush(any(StudyGuide.class))).thenAnswer(inv -> inv.getArgument(0));

        // List saved guides
        List<StudyGuideResponse> list = materialService.getStudyGuidesByRoom(10L, "owner@example.com");
        assertEquals(1, list.size());
        assertEquals(77L, list.get(0).id());

        // Non-owner cannot AI-edit or delete
        assertThrows(ForbiddenException.class, () ->
                materialService.editStudyGuideWithAi(77L, new EditStudyGuideRequest("Simplify"), "other@example.com"));
        assertThrows(ForbiddenException.class, () ->
                materialService.deleteStudyGuide(77L, "other@example.com"));

        // Owner AI-edits and persists
        StudyGuideResponse revised = new StudyGuideResponse(
                77L,
                "Deadlocks Simplified",
                "Shorter overview.",
                List.of(new StudyGuideResponse.ConceptItem("Deadlock", "Mutual blocking.")),
                List.of("Item 1"),
                List.of(),
                List.of("notes.pdf"),
                List.of(),
                "EXAM_PREP",
                savedEntity.getCreatedAt(),
                Instant.now()
        );
        when(studyGuideAiGenerator.reviseStudyGuide(any(), any(), any(), eq("Make it simpler")))
                .thenReturn(revised);

        StudyGuideResponse updated = materialService.editStudyGuideWithAi(
                77L, new EditStudyGuideRequest("Make it simpler"), "owner@example.com"
        );
        assertEquals("Deadlocks Simplified", updated.title());
        assertEquals("Shorter overview.", updated.overview());
        verify(studyGuideRepository).saveAndFlush(savedEntity);

        // Owner deletes guide
        materialService.deleteStudyGuide(77L, "owner@example.com");
        verify(studyGuideRepository).delete(savedEntity);
    }

    @Test
    @DisplayName("Blocks KICKED/LEFT members from editing their study guide with AI")
    void blocksRemovedMemberFromEditingStudyGuideWithAi() {
        User proctor = User.builder().id(1L).email("proctor@example.com").build();
        User removedUser = User.builder().id(2L).email("removed@example.com").build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        StudyGuide guide = StudyGuide.builder()
                .id(88L)
                .room(room)
                .owner(removedUser)
                .title("My Guide")
                .overview("Overview")
                .build();

        when(userRepository.findByEmail("removed@example.com")).thenReturn(Optional.of(removedUser));
        when(studyGuideRepository.findById(88L)).thenReturn(Optional.of(guide));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(false);

        assertThrows(ForbiddenException.class, () -> materialService.editStudyGuideWithAi(
                88L, new EditStudyGuideRequest("Add examples"), "removed@example.com"
        ));
        verify(studyGuideAiGenerator, never()).reviseStudyGuide(any(), any(), any(), any());
    }

    @Test
    @DisplayName("Deleting a reference material flips dependent quizzes and their questions to UNGROUNDED")
    void deletingReferenceMaterialFlipsQuizzesToUngrounded() {
        User proctor = User.builder().id(1L).email("proctor@example.com").build();
        Room room = Room.builder().id(10L).title("OS").proctor(proctor).build();
        Material material = Material.builder()
                .id(55L)
                .room(room)
                .originalFilename("slides.pdf")
                .storageKey("slides.pdf")
                .build();
        edu.citu.tarsiq.quiz.entity.Question q = edu.citu.tarsiq.quiz.entity.Question.builder()
                .id(301L)
                .questionText("Q1")
                .groundingStatus(edu.citu.tarsiq.quiz.entity.GroundingStatus.GROUNDED)
                .build();
        edu.citu.tarsiq.quiz.entity.Quiz quiz = edu.citu.tarsiq.quiz.entity.Quiz.builder()
                .id(200L)
                .room(room)
                .material(material)
                .referenceMaterials(new java.util.ArrayList<>(List.of(material)))
                .groundingMode(edu.citu.tarsiq.quiz.entity.GroundingMode.GROUNDED)
                .groundingCheckedAt(Instant.now())
                .build();
        quiz.addQuestion(q);

        when(userRepository.findByEmail("proctor@example.com")).thenReturn(Optional.of(proctor));
        when(materialRepository.findById(55L)).thenReturn(Optional.of(material));
        when(quizRepository.findByRoomIdOrderByCreatedAtDesc(10L)).thenReturn(List.of(quiz));

        materialService.deleteMaterial(55L, "proctor@example.com");

        assertEquals(edu.citu.tarsiq.quiz.entity.GroundingMode.UNGROUNDED, quiz.getGroundingMode());
        assertNull(quiz.getGroundingCheckedAt());
        assertEquals(edu.citu.tarsiq.quiz.entity.GroundingStatus.UNGROUNDED, q.getGroundingStatus());
        verify(quizRepository).saveAndFlush(quiz);
    }
}
