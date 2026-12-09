package edu.citu.tarsiq.quiz;

import edu.citu.tarsiq.ai.OpenAiChatClient;
import edu.citu.tarsiq.attempt.entity.Attempt;
import edu.citu.tarsiq.attempt.repository.AttemptRepository;
import edu.citu.tarsiq.attempt.repository.ExamProgressRepository;
import edu.citu.tarsiq.attempt.repository.MicroDefenseRepository;
import edu.citu.tarsiq.auth.UserAccountService;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.common.exception.BadRequestException;
import edu.citu.tarsiq.common.exception.ForbiddenException;
import edu.citu.tarsiq.common.exception.ResourceNotFoundException;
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
import edu.citu.tarsiq.room.entity.RoomRole;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

@Service
@RequiredArgsConstructor
public class QuizService {

    private static final int MAX_AI_MATERIALS = 3;

    private final QuizRepository quizRepository;
    private final MaterialRepository materialRepository;
    private final MaterialStorageService materialStorageService;
    private final AttemptRepository attemptRepository;
    private final MicroDefenseRepository microDefenseRepository;
    private final ExamProgressRepository examProgressRepository;
    private final UserAccountService userAccountService;
    private final RoomAccessGuard roomAccessGuard;
    private final QuizAiGenerator quizAiGenerator;
    private final QuizGroundingChecker quizGroundingChecker;
    private final QuizMapper quizMapper;

    @Autowired(required = false)
    private PlatformTransactionManager transactionManager;

    private <T> T inReadOnlyTx(Supplier<T> work) {
        if (transactionManager == null) {
            return work.get();
        }
        TransactionTemplate template = new TransactionTemplate(transactionManager);
        template.setReadOnly(true);
        return template.execute(status -> work.get());
    }

    private record MaterialDraftContext(
            List<Long> materialIds,
            List<String> materialFilenames,
            String label,
            String combinedText,
            List<OpenAiChatClient.MediaAttachment> attachments
    ) {}

    @Transactional
    public QuizDetailResponse generateQuizFromMaterial(
            Long materialId,
            GenerateQuizRequest request,
            String proctorEmail
    ) {
        User proctor = userAccountService.requireByEmail(proctorEmail);
        Material material = materialRepository.findById(materialId)
                .orElseThrow(() -> new ResourceNotFoundException("Material", "id", materialId));

        Room room = material.getRoom();
        roomAccessGuard.requireProctor(room, proctor, "Only the room proctor can generate quizzes from this material");

        List<OpenAiChatClient.MediaAttachment> attachments = loadMultimodalAttachment(material);
        String extractedText = material.getExtractedText() != null ? material.getExtractedText() : "";
        if (extractedText.isBlank() && attachments.isEmpty()) {
            throw new BadRequestException("Material has no readable text or visual file available for quiz generation");
        }

        GenerateQuizRequest effectiveRequest = request != null
                ? request
                : new GenerateQuizRequest(null, null, null, null, null);

        DifficultyLevel difficulty = effectiveRequest.resolvedDifficulty();
        QuizAiGenerator.GeneratedQuizDraft draft = attachments.isEmpty()
                ? quizAiGenerator.generateQuiz(
                        material.getOriginalFilename(),
                        extractedText,
                        effectiveRequest.resolvedQuestionCount(),
                        difficulty
                )
                : quizAiGenerator.generateQuiz(
                        material.getOriginalFilename(),
                        extractedText,
                        attachments,
                        effectiveRequest.resolvedQuestionCount(),
                        difficulty
                );

        String resolvedTitle = (effectiveRequest.title() != null && !effectiveRequest.title().isBlank())
                ? effectiveRequest.title().trim()
                : draft.title();

        Quiz quiz = Quiz.builder()
                .room(room)
                .material(material)
                .groundingMode(GroundingMode.GROUNDED)
                .referenceMaterials(new ArrayList<>(List.of(material)))
                .createdBy(proctor)
                .title(resolvedTitle)
                .description(draft.description())
                .difficulty(difficulty)
                .timeLimitMinutes(effectiveRequest.resolvedTimeLimitMinutes())
                .published(effectiveRequest.resolvedPublishImmediately())
                .allowRetake(effectiveRequest.resolvedAllowRetake())
                .deadlineAt(effectiveRequest.deadlineAt())
                .build();

        int order = 1;
        for (QuizAiGenerator.GeneratedQuestionDraft q : draft.questions()) {
            quiz.addQuestion(Question.builder()
                    .questionOrder(order++)
                    .questionType(QuestionType.MULTIPLE_CHOICE)
                    .questionText(q.questionText())
                    .optionA(q.optionA())
                    .optionB(q.optionB())
                    .optionC(q.optionC())
                    .optionD(q.optionD())
                    .correctOption(q.correctOption())
                    .explanation(q.explanation())
                    .difficulty(q.difficulty())
                    .expectedTimeSeconds(q.expectedTimeSeconds())
                    .build());
        }

        Quiz savedQuiz = quizRepository.saveAndFlush(quiz);
        return quizMapper.toDetail(savedQuiz, true);
    }

    public DraftQuestionsResponse draftQuestionsFromMaterial(
            Long materialId,
            GenerateQuizRequest request,
            String proctorEmail
    ) {
        MaterialDraftContext ctx = inReadOnlyTx(() -> {
            User proctor = userAccountService.requireByEmail(proctorEmail);
            Material material = materialRepository.findById(materialId)
                    .orElseThrow(() -> new ResourceNotFoundException("Material", "id", materialId));

            roomAccessGuard.requireProctor(
                    material.getRoom(),
                    proctor,
                    "Only the room proctor can generate AI questions from this material"
            );

            List<OpenAiChatClient.MediaAttachment> attachments = loadMultimodalAttachment(material);
            String extractedText = material.getExtractedText() != null ? material.getExtractedText() : "";
            if (extractedText.isBlank() && attachments.isEmpty()) {
                throw new BadRequestException("Material has no readable text or visual file available for AI generation");
            }
            return new MaterialDraftContext(
                    List.of(material.getId()),
                    List.of(material.getOriginalFilename()),
                    material.getOriginalFilename(),
                    extractedText,
                    attachments
            );
        });

        GenerateQuizRequest effectiveRequest = request != null
                ? request
                : new GenerateQuizRequest(null, null, null, null, null);

        DifficultyLevel difficulty = effectiveRequest.resolvedDifficulty();
        QuizAiGenerator.DraftedQuestionsResult draft = quizAiGenerator.generateTypedQuestions(
                ctx.label(),
                ctx.combinedText(),
                ctx.attachments(),
                QuestionType.MULTIPLE_CHOICE,
                effectiveRequest.resolvedQuestionCount(),
                difficulty
        );

        return new DraftQuestionsResponse(
                draft.suggestedTitle(),
                draft.suggestedDescription(),
                QuestionType.MULTIPLE_CHOICE,
                ctx.materialIds().get(0),
                ctx.materialFilenames().get(0),
                ctx.materialIds(),
                ctx.materialFilenames(),
                draft.questions()
        );
    }

    public DraftQuestionsResponse draftQuestionsFromRoomMaterials(
            Long roomId,
            DraftRoomQuestionsRequest request,
            String proctorEmail
    ) {
        MaterialDraftContext ctx = inReadOnlyTx(() -> {
            User proctor = userAccountService.requireByEmail(proctorEmail);
            Room room = roomAccessGuard.findRoomOrThrow(roomId);
            roomAccessGuard.requireProctor(
                    room,
                    proctor,
                    "Only the room proctor can generate AI questions in this room"
            );

            Set<Long> uniqueIds = new LinkedHashSet<>();
            if (request != null && request.materialIds() != null) {
                for (Long id : request.materialIds()) {
                    if (id != null) uniqueIds.add(id);
                }
            }
            if (uniqueIds.isEmpty()) {
                throw new BadRequestException("Select at least one room material for AI question generation.");
            }
            if (uniqueIds.size() > MAX_AI_MATERIALS) {
                throw new BadRequestException("You can connect at most " + MAX_AI_MATERIALS + " materials per AI generation.");
            }

            List<Material> materials = new ArrayList<>();
            List<OpenAiChatClient.MediaAttachment> attachments = new ArrayList<>();
            StringBuilder combinedText = new StringBuilder();
            for (Long matId : uniqueIds) {
                Material mat = materialRepository.findById(matId)
                        .orElseThrow(() -> new ResourceNotFoundException("Material", "id", matId));
                if (!mat.getRoom().getId().equals(room.getId())) {
                    throw new BadRequestException("Selected material does not belong to this room");
                }
                materials.add(mat);
                attachments.addAll(loadMultimodalAttachment(mat));
                if (mat.getExtractedText() != null && !mat.getExtractedText().isBlank()) {
                    combinedText.append("--- FILE: ").append(mat.getOriginalFilename()).append(" ---\n")
                            .append(mat.getExtractedText().trim()).append("\n\n");
                }
            }

            if (combinedText.toString().isBlank() && attachments.isEmpty()) {
                throw new BadRequestException("Selected materials have no readable text or visual files available for AI generation.");
            }

            List<Long> resolvedIds = materials.stream().map(Material::getId).toList();
            List<String> resolvedNames = materials.stream().map(Material::getOriginalFilename).toList();
            String label = resolvedNames.size() == 1
                    ? resolvedNames.get(0)
                    : resolvedNames.get(0) + " (+" + (resolvedNames.size() - 1) + " more)";
            return new MaterialDraftContext(
                    resolvedIds,
                    resolvedNames,
                    label,
                    combinedText.toString(),
                    attachments
            );
        });

        QuestionType questionType = request.resolvedQuestionType();
        QuizAiGenerator.DraftedQuestionsResult draft = quizAiGenerator.generateTypedQuestions(
                ctx.label(),
                ctx.combinedText(),
                ctx.attachments(),
                questionType,
                request.resolvedQuestionCount(),
                request.resolvedDifficulty()
        );

        return new DraftQuestionsResponse(
                draft.suggestedTitle(),
                draft.suggestedDescription(),
                questionType,
                ctx.materialIds().get(0),
                ctx.materialFilenames().get(0),
                ctx.materialIds(),
                ctx.materialFilenames(),
                draft.questions()
        );
    }

    private List<OpenAiChatClient.MediaAttachment> loadMultimodalAttachment(Material material) {
        if (materialStorageService == null || material == null || material.getStorageKey() == null) {
            return List.of();
        }
        String contentType = material.getContentType() != null ? material.getContentType().toLowerCase(Locale.ROOT) : "";
        boolean isMultimodalType = contentType.equals("application/pdf") || contentType.startsWith("image/");
        if (!isMultimodalType) {
            return List.of();
        }
        try {
            var resource = materialStorageService.load(material.getStorageKey());
            if (resource == null) return List.of();
            byte[] bytes = resource.getContentAsByteArray();
            if (bytes == null || bytes.length == 0) return List.of();
            return List.of(new OpenAiChatClient.MediaAttachment(
                    material.getOriginalFilename(),
                    contentType,
                    bytes
            ));
        } catch (Exception ignored) {
            return List.of();
        }
    }

    @Transactional
    public QuizDetailResponse createManualQuiz(
            Long roomId,
            CreateManualQuizRequest request,
            String proctorEmail
    ) {
        User proctor = userAccountService.requireByEmail(proctorEmail);
        Room room = roomAccessGuard.findRoomOrThrow(roomId);
        roomAccessGuard.requireProctor(room, proctor, "Only the room proctor can create quizzes in this room");

        GroundingResolution grounding = resolveGrounding(
                room,
                request.groundingMode(),
                request.materialId(),
                request.referenceMaterialIds()
        );

        DifficultyLevel quizDifficulty = request.resolvedDifficulty();
        String trimmedDescription = request.description() != null ? request.description().trim() : null;

        Quiz quiz = Quiz.builder()
                .room(room)
                .material(grounding.primaryMaterial())
                .groundingMode(grounding.mode())
                .referenceMaterials(new ArrayList<>(grounding.materials()))
                .createdBy(proctor)
                .title(request.title().trim())
                .description(trimmedDescription != null && !trimmedDescription.isEmpty() ? trimmedDescription : null)
                .difficulty(quizDifficulty)
                .timeLimitMinutes(request.resolvedTimeLimitMinutes())
                .published(request.resolvedPublishImmediately())
                .allowRetake(request.resolvedAllowRetake())
                .deadlineAt(request.deadlineAt())
                .build();

        int order = 1;
        for (UpdateQuizRequest.QuestionUpdateItem item : request.questions()) {
            quiz.addQuestion(buildQuestionFromItem(order++, item, quizDifficulty));
        }

        // AI-only grounding determination: when publishing immediately, run AI verification now
        if (quiz.isPublished()) {
            applyAiGroundingVerdict(quiz);
        }

        Quiz savedQuiz = quizRepository.saveAndFlush(quiz);
        return quizMapper.toDetail(savedQuiz, true);
    }

    @Transactional
    public QuizDetailResponse updateQuiz(
            Long quizId,
            UpdateQuizRequest request,
            String proctorEmail
    ) {
        User proctor = userAccountService.requireByEmail(proctorEmail);
        Quiz quiz = findQuizOrThrow(quizId);
        roomAccessGuard.requireProctor(quiz.getRoom(), proctor, "Only the room proctor can edit this quiz");

        quiz.setTitle(request.title().trim());
        quiz.setDescription(request.description() != null ? request.description().trim() : null);
        if (request.difficulty() != null) {
            quiz.setDifficulty(request.difficulty());
        }
        if (request.groundingMode() != null || request.referenceMaterialIds() != null) {
            GroundingResolution grounding = resolveGrounding(
                    quiz.getRoom(),
                    request.groundingMode(),
                    null,
                    request.referenceMaterialIds()
            );
            quiz.setGroundingMode(grounding.mode());
            quiz.setMaterial(grounding.primaryMaterial());
            quiz.setReferenceMaterials(new ArrayList<>(grounding.materials()));
        }
        if (request.timeLimitMinutes() != null) {
            quiz.setTimeLimitMinutes(request.timeLimitMinutes());
        }
        if (request.allowRetake() != null) {
            quiz.setAllowRetake(request.allowRetake());
        }
        quiz.setDeadlineAt(request.deadlineAt());
        quiz.setGroundingCheckedAt(null);

        List<Question> existingQuestions = new ArrayList<>(quiz.getQuestions());
        Map<Long, Question> existingById = new java.util.LinkedHashMap<>();
        for (Question existing : existingQuestions) {
            if (existing.getId() != null) {
                existingById.put(existing.getId(), existing);
            }
        }

        Set<Question> retained = java.util.Collections.newSetFromMap(new java.util.IdentityHashMap<>());
        List<Question> updatedOrder = new ArrayList<>(request.questions().size());
        int positionalIndex = 0;

        for (int i = 0; i < request.questions().size(); i++) {
            UpdateQuizRequest.QuestionUpdateItem item = request.questions().get(i);
            int order = i + 1;
            Question built = buildQuestionFromItem(order, item, quiz.getDifficulty());

            Question target = null;
            if (item.id() != null) {
                Question matched = existingById.get(item.id());
                if (matched != null && !retained.contains(matched)) {
                    target = matched;
                }
            } else {
                while (positionalIndex < existingQuestions.size()
                        && retained.contains(existingQuestions.get(positionalIndex))) {
                    positionalIndex++;
                }
                if (positionalIndex < existingQuestions.size()) {
                    target = existingQuestions.get(positionalIndex++);
                }
            }

            if (target != null) {
                copyQuestionFields(target, built);
                retained.add(target);
                updatedOrder.add(target);
            } else {
                built.setQuiz(quiz);
                updatedOrder.add(built);
            }
        }

        List<Question> removed = existingQuestions.stream()
                .filter(q -> !retained.contains(q))
                .toList();
        if (!removed.isEmpty() && attemptRepository.existsByQuizId(quizId)) {
            throw new BadRequestException(
                    "Cannot remove questions from a quiz that already has student submissions. "
                            + "Edit existing questions or add new ones instead."
            );
        }

        quiz.getQuestions().clear();
        quiz.getQuestions().addAll(updatedOrder);

        if (quiz.isPublished()) {
            applyAiGroundingVerdict(quiz);
        }

        Quiz saved = quizRepository.saveAndFlush(quiz);
        return quizMapper.toDetail(saved, true);
    }

    private void copyQuestionFields(Question target, Question source) {
        target.setQuestionOrder(source.getQuestionOrder());
        target.setQuestionType(source.getQuestionType());
        target.setQuestionText(source.getQuestionText());
        target.setOptionA(source.getOptionA());
        target.setOptionB(source.getOptionB());
        target.setOptionC(source.getOptionC());
        target.setOptionD(source.getOptionD());
        target.setCorrectOption(source.getCorrectOption());
        target.setCorrectAnswer(source.getCorrectAnswer());
        target.setCaseSensitive(source.getCaseSensitive());
        target.setExplanation(source.getExplanation());
        target.setDifficulty(source.getDifficulty());
        target.setExpectedTimeSeconds(source.getExpectedTimeSeconds());
        target.setGroundingStatus(GroundingStatus.UNCHECKED);
        target.setGroundingNote(null);
    }

    private GroundingResolution resolveGrounding(
            Room room,
            GroundingMode requestedMode,
            Long legacyMaterialId,
            List<Long> requestedMaterialIds
    ) {
        Set<Long> uniqueIds = new LinkedHashSet<>();
        if (requestedMaterialIds != null) {
            for (Long id : requestedMaterialIds) {
                if (id != null) {
                    uniqueIds.add(id);
                }
            }
        }
        if (legacyMaterialId != null) {
            uniqueIds.add(legacyMaterialId);
        }

        if (uniqueIds.size() > MAX_AI_MATERIALS) {
            throw new BadRequestException("You can attach at most " + MAX_AI_MATERIALS + " materials to an exam.");
        }

        // Grounding mode is strictly determined by AI — never manually forced by the proctor.
        // If no materials are attached, it is UNGROUNDED; if materials are attached, it starts
        // UNGROUNDED (unchecked) until AI grounding verification confirms all questions match.
        if (uniqueIds.isEmpty()) {
            return new GroundingResolution(GroundingMode.UNGROUNDED, null, List.of());
        }

        List<Material> resolved = new ArrayList<>();
        for (Long matId : uniqueIds) {
            Material mat = materialRepository.findById(matId)
                    .orElseThrow(() -> new ResourceNotFoundException("Material", "id", matId));
            if (!mat.getRoom().getId().equals(room.getId())) {
                throw new BadRequestException("Selected material does not belong to this room");
            }
            resolved.add(mat);
        }

        return new GroundingResolution(GroundingMode.UNGROUNDED, resolved.get(0), resolved);
    }

    private record GroundingResolution(
            GroundingMode mode,
            Material primaryMaterial,
            List<Material> materials
    ) {}

    private Question buildQuestionFromItem(
            int order,
            UpdateQuizRequest.QuestionUpdateItem item,
            DifficultyLevel fallbackDifficulty
    ) {
        QuestionType type = item.resolvedQuestionType();
        DifficultyLevel qDiff = item.difficulty() != null ? item.difficulty() : fallbackDifficulty;
        int defaultExpected = type == QuestionType.ESSAY
                ? 120
                : QuizAiGenerator.defaultExpectedSeconds(qDiff);
        int expectedSec = item.expectedTimeSeconds() != null
                ? item.expectedTimeSeconds()
                : defaultExpected;
        String explanation = item.explanation() != null && !item.explanation().isBlank()
                ? item.explanation().trim()
                : null;

        Question.QuestionBuilder builder = Question.builder()
                .questionOrder(order)
                .questionType(type)
                .questionText(item.questionText().trim())
                .explanation(explanation)
                .difficulty(qDiff)
                .expectedTimeSeconds(expectedSec);

        if (type == QuestionType.MULTIPLE_CHOICE) {
            if (isBlank(item.optionA()) || isBlank(item.optionB())
                    || isBlank(item.optionC()) || isBlank(item.optionD())) {
                throw new BadRequestException(
                        "Question #" + order + ": Multiple-choice questions require Options A, B, C, and D."
                );
            }
            if (isBlank(item.correctOption())) {
                throw new BadRequestException(
                        "Question #" + order + ": Multiple-choice questions require a correct option (A-D)."
                );
            }
            String normalizedOption = item.correctOption().trim().toUpperCase(Locale.ROOT);
            if (!normalizedOption.matches("^[ABCD]$")) {
                throw new BadRequestException(
                        "Question #" + order + ": Correct option must be A, B, C, or D."
                );
            }
            builder.optionA(item.optionA().trim())
                    .optionB(item.optionB().trim())
                    .optionC(item.optionC().trim())
                    .optionD(item.optionD().trim())
                    .correctOption(normalizedOption)
                    .correctAnswer(null)
                    .caseSensitive(false);
        } else if (type == QuestionType.IDENTIFICATION) {
            List<String> sanitized = QuestionAnswerCodec.sanitizeAcceptedAnswers(item.acceptedAnswers());
            if (sanitized.isEmpty()) {
                throw new BadRequestException(
                        "Question #" + order + ": Identification questions require at least one accepted answer."
                );
            }
            builder.optionA(null)
                    .optionB(null)
                    .optionC(null)
                    .optionD(null)
                    .correctOption(null)
                    .correctAnswer(QuestionAnswerCodec.encodeAcceptedAnswers(sanitized))
                    .caseSensitive(Boolean.TRUE.equals(item.caseSensitive()));
        } else {
            // ESSAY — checked manually by Proctor (AI review layer can plug into referenceAnswer later)
            String referenceGuide = item.referenceAnswer() != null && !item.referenceAnswer().isBlank()
                    ? item.referenceAnswer().trim()
                    : null;
            builder.optionA(null)
                    .optionB(null)
                    .optionC(null)
                    .optionD(null)
                    .correctOption(null)
                    .correctAnswer(referenceGuide)
                    .caseSensitive(false);
        }

        return builder.build();
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    @Transactional(readOnly = true)
    public List<QuizSummaryResponse> getMyQuizzes(String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);
        return quizRepository.findByCreatedByIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .map(quizMapper::toSummary)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<QuizSummaryResponse> getQuizzesByRoom(Long roomId, String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);
        RoomRole role = roomAccessGuard.requireParticipantRole(
                roomId,
                user,
                "You do not have access to quizzes in this room"
        );

        List<Quiz> quizzes = role == RoomRole.PROCTOR
                ? quizRepository.findByRoomIdOrderByCreatedAtDesc(roomId)
                : quizRepository.findByRoomIdAndPublishedTrueOrderByCreatedAtDesc(roomId);

        return quizzes.stream()
                .map(quizMapper::toSummary)
                .toList();
    }

    @Transactional(readOnly = true)
    public QuizDetailResponse getQuizById(Long quizId, String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);
        Quiz quiz = findQuizOrThrow(quizId);
        RoomRole role = roomAccessGuard.requireParticipantRole(
                quiz.getRoom(),
                user,
                "You do not have access to this quiz"
        );

        boolean isProctor = role == RoomRole.PROCTOR;
        if (!isProctor && !quiz.isPublished()) {
            throw new ForbiddenException("This quiz is not published yet");
        }

        return quizMapper.toDetail(quiz, isProctor);
    }

    @Transactional
    public QuizDetailResponse checkQuizGrounding(Long quizId, String proctorEmail) {
        User proctor = userAccountService.requireByEmail(proctorEmail);
        Quiz quiz = findQuizOrThrow(quizId);
        roomAccessGuard.requireProctor(
                quiz.getRoom(),
                proctor,
                "Only the room proctor can run AI grounding verification on this quiz"
        );

        applyAiGroundingVerdict(quiz);
        Quiz saved = quizRepository.saveAndFlush(quiz);
        return quizMapper.toDetail(saved, true);
    }

    @Transactional
    public QuizSummaryResponse setPublished(Long quizId, boolean published, String proctorEmail) {
        User proctor = userAccountService.requireByEmail(proctorEmail);
        Quiz quiz = findQuizOrThrow(quizId);
        roomAccessGuard.requireProctor(
                quiz.getRoom(),
                proctor,
                "Only the room proctor can publish or unpublish this quiz"
        );

        if (published) {
            boolean needsCheck = quiz.getGroundingCheckedAt() == null
                    || quiz.getQuestions().stream().anyMatch(q -> q.resolvedGroundingStatus() == GroundingStatus.UNCHECKED);
            if (needsCheck) {
                applyAiGroundingVerdict(quiz);
            }
        }

        quiz.setPublished(published);
        Quiz saved = quizRepository.saveAndFlush(quiz);
        return quizMapper.toSummary(saved);
    }

    private void applyAiGroundingVerdict(Quiz quiz) {
        List<Material> refs = quiz.resolvedReferenceMaterials();
        if (refs.isEmpty()) {
            for (Question q : quiz.getQuestions()) {
                q.setGroundingStatus(GroundingStatus.UNGROUNDED);
                q.setGroundingNote("No room study materials attached.");
            }
            quiz.setGroundingMode(GroundingMode.UNGROUNDED);
            quiz.setGroundingCheckedAt(Instant.now());
            return;
        }

        if (quizGroundingChecker == null) {
            quiz.setGroundingMode(GroundingMode.GROUNDED);
            quiz.setGroundingCheckedAt(Instant.now());
            return;
        }

        List<OpenAiChatClient.MediaAttachment> attachments = new ArrayList<>();
        for (Material m : refs) {
            attachments.addAll(loadMultimodalAttachment(m));
        }

        Map<Integer, QuizGroundingChecker.QuestionGroundingResult> checked =
                quizGroundingChecker.verifyQuestions(quiz.getQuestions(), refs, attachments);

        List<Question> questions = quiz.getQuestions();
        boolean allGrounded = !questions.isEmpty();
        for (int i = 0; i < questions.size(); i++) {
            QuizGroundingChecker.QuestionGroundingResult res = checked.get(i);
            GroundingStatus status = res != null ? res.status() : GroundingStatus.GROUNDED;
            String note = res != null ? res.note() : "Supported by the selected room materials.";
            questions.get(i).setGroundingStatus(status);
            questions.get(i).setGroundingNote(note);
            if (status != GroundingStatus.GROUNDED) {
                allGrounded = false;
            }
        }
        quiz.setGroundingMode(allGrounded ? GroundingMode.GROUNDED : GroundingMode.UNGROUNDED);
        quiz.setGroundingCheckedAt(Instant.now());
    }

    @Transactional
    public QuizSummaryResponse updateQuizAccess(
            Long quizId,
            UpdateQuizAccessRequest request,
            String proctorEmail
    ) {
        User proctor = userAccountService.requireByEmail(proctorEmail);
        Quiz quiz = findQuizOrThrow(quizId);
        roomAccessGuard.requireProctor(
                quiz.getRoom(),
                proctor,
                "Only the room proctor can update exam retake or deadline settings"
        );

        if (request.allowRetake() != null) {
            quiz.setAllowRetake(request.allowRetake());
        }
        if (Boolean.TRUE.equals(request.clearDeadline())) {
            quiz.setDeadlineAt(null);
        } else if (request.deadlineAt() != null) {
            quiz.setDeadlineAt(request.deadlineAt());
        }

        Quiz saved = quizRepository.saveAndFlush(quiz);
        return quizMapper.toSummary(saved);
    }

    @Transactional
    public void deleteQuiz(Long quizId, String proctorEmail) {
        User proctor = userAccountService.requireByEmail(proctorEmail);
        Quiz quiz = findQuizOrThrow(quizId);
        roomAccessGuard.requireProctor(
                quiz.getRoom(),
                proctor,
                "Only the room proctor can delete this exam"
        );

        List<Attempt> attempts = attemptRepository.findByQuizIdOrderBySubmittedAtDesc(quizId);
        if (!attempts.isEmpty()) {
            List<Long> attemptIds = attempts.stream().map(Attempt::getId).toList();
            microDefenseRepository.deleteByAttemptIdIn(attemptIds);
            microDefenseRepository.flush();
            attemptRepository.deleteAll(attempts);
            attemptRepository.flush();
        }

        examProgressRepository.deleteByQuizId(quizId);
        examProgressRepository.flush();

        if (quiz.getReferenceMaterials() != null) {
            quiz.getReferenceMaterials().clear();
        }
        quizRepository.delete(quiz);
        quizRepository.flush();
    }

    private Quiz findQuizOrThrow(Long quizId) {
        return quizRepository.findById(quizId)
                .orElseThrow(() -> new ResourceNotFoundException("Quiz", "id", quizId));
    }
}
