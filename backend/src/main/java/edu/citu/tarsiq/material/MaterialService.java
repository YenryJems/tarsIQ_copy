package edu.citu.tarsiq.material;

import edu.citu.tarsiq.ai.OpenAiChatClient;
import edu.citu.tarsiq.auth.UserAccountService;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.common.exception.BadRequestException;
import edu.citu.tarsiq.common.exception.ForbiddenException;
import edu.citu.tarsiq.common.exception.ResourceNotFoundException;
import edu.citu.tarsiq.material.dto.EditStudyGuideRequest;
import edu.citu.tarsiq.material.dto.GenerateStudyGuideRequest;
import edu.citu.tarsiq.material.dto.MaterialResponse;
import edu.citu.tarsiq.material.dto.MaterialUploadResponse;
import edu.citu.tarsiq.material.dto.StudyGuideResponse;
import edu.citu.tarsiq.material.entity.Material;
import edu.citu.tarsiq.material.entity.MaterialStatus;
import edu.citu.tarsiq.material.entity.StudyGuide;
import edu.citu.tarsiq.material.repository.MaterialRepository;
import edu.citu.tarsiq.material.repository.StudyGuideRepository;
import edu.citu.tarsiq.material.storage.MaterialStorageService;
import edu.citu.tarsiq.material.storage.StoredMaterial;
import edu.citu.tarsiq.quiz.entity.GroundingMode;
import edu.citu.tarsiq.quiz.entity.GroundingStatus;
import edu.citu.tarsiq.quiz.entity.Question;
import edu.citu.tarsiq.quiz.entity.Quiz;
import edu.citu.tarsiq.quiz.repository.QuizRepository;
import edu.citu.tarsiq.room.RoomAccessGuard;
import edu.citu.tarsiq.room.entity.Room;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Slf4j
public class MaterialService {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private final UserAccountService userAccountService;
    private final RoomAccessGuard roomAccessGuard;
    private final MaterialRepository materialRepository;
    private final StudyGuideRepository studyGuideRepository;
    private final QuizRepository quizRepository;
    private final MaterialStorageService storageService;
    private final DocumentExtractionService documentExtractionService;
    private final MaterialMapper materialMapper;
    private final StudyGuideAiGenerator studyGuideAiGenerator;

    @Transactional
    public MaterialUploadResponse uploadMaterial(
            Long roomId,
            MultipartFile file,
            String proctorEmail
    ) {
        User proctor = userAccountService.requireByEmail(proctorEmail);
        Room room = roomAccessGuard.requireProctor(roomId, proctor, "Only the room proctor can upload materials");

        StoredMaterial stored = storageService.store(file);

        try {
            Material material = Material.builder()
                    .room(room)
                    .uploadedBy(proctor)
                    .originalFilename(stored.originalFilename())
                    .storageKey(stored.storageKey())
                    .contentType(stored.contentType())
                    .fileSize(stored.size())
                    .status(MaterialStatus.PROCESSING)
                    .build();

            String extractedText = "";
            boolean isImage = stored.contentType() != null && stored.contentType().startsWith("image/");
            if (!isImage) {
                try {
                    String candidate = documentExtractionService.extractText(material);
                    extractedText = candidate != null ? candidate : "";
                } catch (RuntimeException extractionError) {
                    log.warn(
                            "Best-effort text extraction skipped for '{}' ({}); keeping original file stored.",
                            stored.originalFilename(),
                            extractionError.getMessage()
                    );
                }
            }
            material.setExtractedText(extractedText);
            material.setStatus(MaterialStatus.COMPLETED);

            Material savedMaterial = materialRepository.saveAndFlush(material);
            return materialMapper.toUploadResponse(savedMaterial, extractedText.length());
        } catch (RuntimeException exception) {
            try {
                storageService.delete(stored.storageKey());
            } catch (RuntimeException cleanupException) {
                exception.addSuppressed(cleanupException);
            }
            throw exception;
        }
    }

    @Transactional(readOnly = true)
    public List<MaterialResponse> getMaterialsByRoom(Long roomId, String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);
        roomAccessGuard.requireParticipantRole(
                roomId,
                user,
                "Only the room proctor and joined test takers can view room materials"
        );

        return materialRepository.findByRoomIdOrderByCreatedAtDesc(roomId)
                .stream()
                .map(materialMapper::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getMaterialText(Long materialId, String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);
        Material material = materialRepository.findById(materialId)
                .orElseThrow(() -> new ResourceNotFoundException("Material", "id", materialId));

        roomAccessGuard.requireParticipantRole(
                material.getRoom(),
                user,
                "You do not have access to this material"
        );

        return materialMapper.toTextPayload(material);
    }

    @Transactional(readOnly = true)
    public LoadedMaterialFile loadMaterialFile(Long materialId, String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);
        Material material = materialRepository.findById(materialId)
                .orElseThrow(() -> new ResourceNotFoundException("Material", "id", materialId));

        roomAccessGuard.requireParticipantRole(
                material.getRoom(),
                user,
                "You do not have access to this material"
        );

        Resource resource = storageService.load(material.getStorageKey());
        return new LoadedMaterialFile(material, resource);
    }

    public record LoadedMaterialFile(Material material, Resource resource) {}

    @Transactional(readOnly = true)
    public List<MaterialResponse> getMyMaterials(String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);
        return materialRepository.findByUploadedByIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .map(materialMapper::toResponse)
                .toList();
    }

    @Transactional
    public StudyGuideResponse generateStudyGuide(
            Long roomId,
            GenerateStudyGuideRequest request,
            String userEmail
    ) {
        User user = userAccountService.requireByEmail(userEmail);
        Room room = roomAccessGuard.findRoomOrThrow(roomId);
        roomAccessGuard.requireParticipantRole(
                room,
                user,
                "Only room participants can generate a study guide for this room"
        );

        GenerateStudyGuideRequest effective = request != null
                ? request
                : new GenerateStudyGuideRequest(null, null, null);

        List<Material> selectedMaterials = new ArrayList<>();
        if (effective.materialIds() != null && !effective.materialIds().isEmpty()) {
            Set<Long> uniqueIds = new LinkedHashSet<>();
            for (Long id : effective.materialIds()) {
                if (id != null) uniqueIds.add(id);
            }
            for (Long matId : uniqueIds) {
                Material mat = materialRepository.findById(matId)
                        .orElseThrow(() -> new ResourceNotFoundException("Material", "id", matId));
                if (!mat.getRoom().getId().equals(room.getId())) {
                    throw new BadRequestException("Selected material does not belong to this room");
                }
                if (isUsableForStudyGuide(mat)) {
                    selectedMaterials.add(mat);
                }
            }
        } else {
            selectedMaterials.addAll(
                    materialRepository.findByRoomIdOrderByCreatedAtDesc(roomId).stream()
                            .filter(this::isUsableForStudyGuide)
                            .toList()
            );
        }

        if (selectedMaterials.isEmpty()) {
            throw new BadRequestException(
                    "No study materials are available in this room yet."
            );
        }

        List<OpenAiChatClient.MediaAttachment> attachments = loadMultimodalAttachments(selectedMaterials);
        StudyGuideResponse generated = attachments.isEmpty()
                ? studyGuideAiGenerator.generateStudyGuide(
                        room.getTitle(),
                        selectedMaterials,
                        effective.resolvedFocusTopic(),
                        effective.resolvedStyle()
                )
                : studyGuideAiGenerator.generateStudyGuide(
                        room.getTitle(),
                        selectedMaterials,
                        attachments,
                        effective.resolvedFocusTopic(),
                        effective.resolvedStyle()
                );

        List<Long> sourceMaterialIds = selectedMaterials.stream()
                .map(Material::getId)
                .filter(id -> id != null)
                .toList();
        List<String> sourceNames = selectedMaterials.stream()
                .map(Material::getOriginalFilename)
                .toList();

        StoredStudyGuideContent content = new StoredStudyGuideContent(
                generated.keyConcepts() != null ? generated.keyConcepts() : List.of(),
                generated.studyChecklist() != null ? generated.studyChecklist() : List.of(),
                generated.practicePrompts() != null ? generated.practicePrompts() : List.of(),
                sourceNames,
                sourceMaterialIds
        );

        Instant now = Instant.now();
        StudyGuide entity = StudyGuide.builder()
                .room(room)
                .owner(user)
                .title(truncate(generated.title(), 255))
                .overview(generated.overview())
                .focusTopic(truncate(effective.resolvedFocusTopic(), 255))
                .style(effective.resolvedStyle())
                .contentJson(serializeStudyGuideContent(content))
                .createdAt(now)
                .updatedAt(now)
                .build();

        StudyGuide saved = studyGuideRepository.saveAndFlush(entity);
        return toStudyGuideResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<StudyGuideResponse> getStudyGuidesByRoom(Long roomId, String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);
        roomAccessGuard.requireParticipantRole(
                roomId,
                user,
                "Only room participants can view saved study guides for this room"
        );
        return studyGuideRepository.findByRoomIdAndOwnerIdOrderByUpdatedAtDesc(roomId, user.getId())
                .stream()
                .map(this::toStudyGuideResponse)
                .toList();
    }

    @Transactional
    public StudyGuideResponse editStudyGuideWithAi(
            Long guideId,
            EditStudyGuideRequest request,
            String userEmail
    ) {
        User user = userAccountService.requireByEmail(userEmail);
        StudyGuide entity = studyGuideRepository.findById(guideId)
                .orElseThrow(() -> new ResourceNotFoundException("StudyGuide", "id", guideId));

        if (entity.getOwner() == null || !entity.getOwner().getId().equals(user.getId())) {
            throw new ForbiddenException("Only the owner can edit this study guide");
        }
        if (entity.getRoom() != null) {
            roomAccessGuard.requireParticipantRole(
                    entity.getRoom(),
                    user,
                    "You must be an active member of this room to edit this study guide"
            );
        }

        StudyGuideResponse existing = toStudyGuideResponse(entity);
        List<Material> materials = new ArrayList<>();
        if (existing.sourceMaterialIds() != null && !existing.sourceMaterialIds().isEmpty()) {
            for (Long matId : existing.sourceMaterialIds()) {
                materialRepository.findById(matId)
                        .filter(m -> m.getRoom() != null && m.getRoom().getId().equals(entity.getRoom().getId()))
                        .filter(this::isUsableForStudyGuide)
                        .ifPresent(materials::add);
            }
        }
        if (materials.isEmpty() && entity.getRoom() != null) {
            materials.addAll(
                    materialRepository.findByRoomIdOrderByCreatedAtDesc(entity.getRoom().getId()).stream()
                            .filter(this::isUsableForStudyGuide)
                            .toList()
            );
        }

        List<OpenAiChatClient.MediaAttachment> attachments = loadMultimodalAttachments(materials);
        StudyGuideResponse revised = studyGuideAiGenerator.reviseStudyGuide(
                existing,
                materials,
                attachments,
                request.instruction().trim()
        );

        StoredStudyGuideContent updatedContent = new StoredStudyGuideContent(
                revised.keyConcepts() != null ? revised.keyConcepts() : List.of(),
                revised.studyChecklist() != null ? revised.studyChecklist() : List.of(),
                revised.practicePrompts() != null ? revised.practicePrompts() : List.of(),
                revised.sourceMaterials() != null ? revised.sourceMaterials() : existing.sourceMaterials(),
                existing.sourceMaterialIds() != null ? existing.sourceMaterialIds() : List.of()
        );

        entity.setTitle(truncate(revised.title(), 255));
        entity.setOverview(revised.overview());
        entity.setContentJson(serializeStudyGuideContent(updatedContent));
        entity.setUpdatedAt(Instant.now());

        StudyGuide saved = studyGuideRepository.saveAndFlush(entity);
        return toStudyGuideResponse(saved);
    }

    @Transactional
    public void deleteStudyGuide(Long guideId, String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);
        StudyGuide entity = studyGuideRepository.findById(guideId)
                .orElseThrow(() -> new ResourceNotFoundException("StudyGuide", "id", guideId));
        if (entity.getOwner() == null || !entity.getOwner().getId().equals(user.getId())) {
            throw new ForbiddenException("Only the owner can delete this study guide");
        }
        studyGuideRepository.delete(entity);
    }

    private StudyGuideResponse toStudyGuideResponse(StudyGuide entity) {
        StoredStudyGuideContent content = deserializeStudyGuideContent(entity.getContentJson());
        return new StudyGuideResponse(
                entity.getId(),
                entity.getTitle(),
                entity.getOverview(),
                content.keyConcepts() != null ? content.keyConcepts() : List.of(),
                content.studyChecklist() != null ? content.studyChecklist() : List.of(),
                content.practicePrompts() != null ? content.practicePrompts() : List.of(),
                content.sourceMaterials() != null ? content.sourceMaterials() : List.of(),
                content.sourceMaterialIds() != null ? content.sourceMaterialIds() : List.of(),
                entity.getStyle(),
                entity.getCreatedAt(),
                entity.getUpdatedAt()
        );
    }

    private String serializeStudyGuideContent(StoredStudyGuideContent content) {
        try {
            return OBJECT_MAPPER.writeValueAsString(content);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to serialize study guide content", ex);
        }
    }

    private StoredStudyGuideContent deserializeStudyGuideContent(String json) {
        if (json == null || json.isBlank()) {
            return new StoredStudyGuideContent(List.of(), List.of(), List.of(), List.of(), List.of());
        }
        try {
            return OBJECT_MAPPER.readValue(json, StoredStudyGuideContent.class);
        } catch (Exception ex) {
            log.warn("Failed to deserialize study guide content JSON: {}", ex.getMessage());
            return new StoredStudyGuideContent(List.of(), List.of(), List.of(), List.of(), List.of());
        }
    }

    private String truncate(String value, int maxLen) {
        if (value == null) return null;
        return value.length() > maxLen ? value.substring(0, maxLen) : value;
    }

    private record StoredStudyGuideContent(
            List<StudyGuideResponse.ConceptItem> keyConcepts,
            List<String> studyChecklist,
            List<StudyGuideResponse.PracticePrompt> practicePrompts,
            List<String> sourceMaterials,
            List<Long> sourceMaterialIds
    ) {}

    private boolean isUsableForStudyGuide(Material mat) {
        if (mat == null) return false;
        if (mat.getExtractedText() != null && !mat.getExtractedText().isBlank()) return true;
        String ct = mat.getContentType() != null ? mat.getContentType().toLowerCase(java.util.Locale.ROOT) : "";
        return mat.getStorageKey() != null && (ct.equals("application/pdf") || ct.startsWith("image/"));
    }

    private List<OpenAiChatClient.MediaAttachment> loadMultimodalAttachments(List<Material> materials) {
        if (storageService == null) return List.of();
        List<OpenAiChatClient.MediaAttachment> result = new ArrayList<>();
        for (Material mat : materials) {
            if (mat.getStorageKey() == null) continue;
            String ct = mat.getContentType() != null ? mat.getContentType().toLowerCase(java.util.Locale.ROOT) : "";
            if (!ct.equals("application/pdf") && !ct.startsWith("image/")) continue;
            try {
                Resource resource = storageService.load(mat.getStorageKey());
                if (resource == null) continue;
                byte[] bytes = resource.getContentAsByteArray();
                if (bytes != null && bytes.length > 0) {
                    result.add(new OpenAiChatClient.MediaAttachment(mat.getOriginalFilename(), ct, bytes));
                }
            } catch (Exception ignored) {
                // fall back to extracted text for this material
            }
        }
        return result;
    }

    @Transactional
    public void deleteMaterial(Long materialId, String proctorEmail) {
        User proctor = userAccountService.requireByEmail(proctorEmail);
        Material material = materialRepository.findById(materialId)
                .orElseThrow(() -> new ResourceNotFoundException("Material", "id", materialId));

        Room room = material.getRoom();
        roomAccessGuard.requireProctor(
                room,
                proctor,
                "Only the room proctor can delete room materials"
        );

        List<Quiz> roomQuizzes = quizRepository.findByRoomIdOrderByCreatedAtDesc(room.getId());
        for (Quiz quiz : roomQuizzes) {
            boolean modified = false;
            if (quiz.getMaterial() != null && materialId.equals(quiz.getMaterial().getId())) {
                quiz.setMaterial(null);
                modified = true;
            }
            if (quiz.getReferenceMaterials() != null
                    && quiz.getReferenceMaterials().removeIf(m -> m != null && materialId.equals(m.getId()))) {
                modified = true;
            }
            if (modified) {
                boolean hasRemainingRefs = quiz.getMaterial() != null
                        || (quiz.getReferenceMaterials() != null && !quiz.getReferenceMaterials().isEmpty());
                if (quiz.getMaterial() == null
                        && quiz.getReferenceMaterials() != null
                        && !quiz.getReferenceMaterials().isEmpty()) {
                    quiz.setMaterial(quiz.getReferenceMaterials().get(0));
                }
                if (!hasRemainingRefs) {
                    quiz.setGroundingMode(GroundingMode.UNGROUNDED);
                }
                quiz.setGroundingCheckedAt(null);
                if (quiz.getQuestions() != null) {
                    String note = hasRemainingRefs
                            ? "A reference room material was deleted; re-run grounding check."
                            : "Reference room material was deleted.";
                    for (Question q : quiz.getQuestions()) {
                        q.setGroundingStatus(GroundingStatus.UNGROUNDED);
                        q.setGroundingNote(note);
                    }
                }
                quizRepository.saveAndFlush(quiz);
            }
        }

        String storageKey = material.getStorageKey();
        materialRepository.delete(material);
        materialRepository.flush();

        if (storageKey != null && !storageKey.isBlank()) {
            if (TransactionSynchronizationManager.isSynchronizationActive()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        deleteStoredFile(storageKey, materialId);
                    }
                });
            } else {
                deleteStoredFile(storageKey, materialId);
            }
        }
    }

    private void deleteStoredFile(String storageKey, Long materialId) {
        try {
            storageService.delete(storageKey);
        } catch (RuntimeException storageEx) {
            log.warn("Deleted material {} from DB but could not delete file '{}': {}",
                    materialId, storageKey, storageEx.getMessage());
        }
    }
}
