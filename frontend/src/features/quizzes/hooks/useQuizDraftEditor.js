import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toApiError } from '@/lib/httpClient';
import { quizApi } from '../api/quizApi';
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '../utils/deadlineUtils';

function createBlankQuestion(defaultDifficulty = 'MEDIUM', questionType = 'MULTIPLE_CHOICE') {
  return {
    localKey: `new-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    questionType,
    questionText: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctOption: 'A',
    acceptedAnswers: [''],
    caseSensitive: false,
    referenceAnswer: '',
    explanation: '',
    difficulty: defaultDifficulty,
    expectedTimeSeconds: questionType === 'ESSAY' ? 120 : 35,
  };
}

export function buildInitialDraft(quiz) {
  const initialRefs = Array.isArray(quiz?.referenceMaterials) && quiz.referenceMaterials.length > 0
    ? quiz.referenceMaterials.map((m) => Number(m.id))
    : quiz?.materialId
      ? [Number(quiz.materialId)]
      : [];
  const initialGrounding =
    quiz?.groundingMode || (initialRefs.length > 0 ? 'GROUNDED' : 'UNGROUNDED');

  return {
    title: quiz?.title || '',
    description: quiz?.description || '',
    difficulty: quiz?.difficulty || 'MEDIUM',
    groundingMode: initialGrounding,
    referenceMaterialIds: initialRefs,
    timeLimitMinutes: quiz?.timeLimitMinutes ?? 20,
    allowRetake: Boolean(quiz?.allowRetake),
    deadlineLocal: toDateTimeLocalValue(quiz?.deadlineAt),
    questions: (quiz?.questions || []).map((q, index) => {
      const qType = q.questionType || 'MULTIPLE_CHOICE';
      const parsedAccepted =
        Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.length > 0
          ? q.acceptedAnswers
          : [''];
      return {
        localKey: `q-slot-${index}`,
        questionType: qType,
        questionText: q.questionText || '',
        optionA: q.optionA || '',
        optionB: q.optionB || '',
        optionC: q.optionC || '',
        optionD: q.optionD || '',
        correctOption: String(q.correctOption || 'A').toUpperCase(),
        acceptedAnswers: parsedAccepted,
        caseSensitive: Boolean(q.caseSensitive),
        referenceAnswer: q.referenceAnswer || '',
        explanation: q.explanation || '',
        difficulty: q.difficulty || quiz?.difficulty || 'MEDIUM',
        expectedTimeSeconds: q.expectedTimeSeconds ?? (qType === 'ESSAY' ? 120 : 35),
        groundingStatus: q.groundingStatus || 'UNCHECKED',
        groundingNote: q.groundingNote || null,
      };
    }),
  };
}

function validateDraft(draft) {
  const errors = {};
  const trimmedTitle = String(draft.title || '').trim();
  const parsedMinutes = Number(draft.timeLimitMinutes);

  if (!trimmedTitle) {
    errors.title = 'Quiz title is required.';
  } else if (trimmedTitle.length > 255) {
    errors.title = 'Title must be at most 255 characters.';
  }

  if (!Number.isInteger(parsedMinutes) || parsedMinutes < 1 || parsedMinutes > 180) {
    errors.timeLimitMinutes = 'Time limit must be between 1 and 180 minutes.';
  }

  if (!draft.questions.length) {
    errors.questions = 'Quiz must contain at least one question.';
  }

  draft.questions.forEach((q, idx) => {
    const qType = q.questionType || 'MULTIPLE_CHOICE';
    if (!String(q.questionText || '').trim()) {
      errors[`questions[${idx}].questionText`] = 'Question text is required.';
    }
    if (qType === 'MULTIPLE_CHOICE') {
      if (!String(q.optionA || '').trim()) {
        errors[`questions[${idx}].optionA`] = 'Option A is required.';
      }
      if (!String(q.optionB || '').trim()) {
        errors[`questions[${idx}].optionB`] = 'Option B is required.';
      }
      if (!String(q.optionC || '').trim()) {
        errors[`questions[${idx}].optionC`] = 'Option C is required.';
      }
      if (!String(q.optionD || '').trim()) {
        errors[`questions[${idx}].optionD`] = 'Option D is required.';
      }
      if (!/^[ABCD]$/.test(String(q.correctOption || '').toUpperCase())) {
        errors[`questions[${idx}].correctOption`] = 'Correct option must be A, B, C, or D.';
      }
    } else if (qType === 'IDENTIFICATION') {
      const validAnswers = (q.acceptedAnswers || [])
        .map((a) => String(a || '').trim())
        .filter(Boolean);
      if (validAnswers.length === 0) {
        errors[`questions[${idx}].acceptedAnswers`] =
          'Add at least one accepted answer for this identification item.';
      }
    }
    const seconds = Number(q.expectedTimeSeconds);
    if (!Number.isInteger(seconds) || seconds < 5 || seconds > 1200) {
      errors[`questions[${idx}].expectedTimeSeconds`] =
        'Expected time must be between 5 and 1200 seconds.';
    }
  });

  return errors;
}

function toUpdatePayload(draft) {
  return {
    title: String(draft.title || '').trim(),
    description: String(draft.description || '').trim() || null,
    difficulty: draft.difficulty,
    referenceMaterialIds: (draft.referenceMaterialIds || []).slice(0, 3),
    timeLimitMinutes: Number(draft.timeLimitMinutes),
    allowRetake: Boolean(draft.allowRetake),
    deadlineAt: fromDateTimeLocalValue(draft.deadlineLocal),
    questions: draft.questions.map((q) => {
      const qType = q.questionType || 'MULTIPLE_CHOICE';
      const cleanedAccepted = (q.acceptedAnswers || [])
        .map((a) => String(a || '').trim())
        .filter(Boolean);
      return {
        id: Number.isInteger(Number(q.id)) && Number(q.id) > 0 ? Number(q.id) : null,
        questionType: qType,
        questionText: String(q.questionText || '').trim(),
        optionA: qType === 'MULTIPLE_CHOICE' ? String(q.optionA || '').trim() : null,
        optionB: qType === 'MULTIPLE_CHOICE' ? String(q.optionB || '').trim() : null,
        optionC: qType === 'MULTIPLE_CHOICE' ? String(q.optionC || '').trim() : null,
        optionD: qType === 'MULTIPLE_CHOICE' ? String(q.optionD || '').trim() : null,
        correctOption:
          qType === 'MULTIPLE_CHOICE' ? String(q.correctOption || 'A').toUpperCase() : null,
        acceptedAnswers: qType === 'IDENTIFICATION' ? cleanedAccepted : null,
        caseSensitive: qType === 'IDENTIFICATION' ? Boolean(q.caseSensitive) : false,
        referenceAnswer:
          qType === 'ESSAY' ? String(q.referenceAnswer || '').trim() || null : null,
        explanation: String(q.explanation || '').trim() || null,
        difficulty: q.difficulty || draft.difficulty,
        expectedTimeSeconds: Number(q.expectedTimeSeconds),
      };
    }),
  };
}

export function useQuizDraftEditor({ room, quiz }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(() => buildInitialDraft(quiz));
  const [isDirty, setIsDirty] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saveError, setSaveError] = useState(null);
  const [statusMessage, setStatusMessage] = useState(null);
  const [confirmUnpublishOpen, setConfirmUnpublishOpen] = useState(false);

  const updateMutation = useMutation({
    mutationFn: (payload) => quizApi.updateQuiz(quiz.id, payload),
    onSuccess: (updatedQuiz) => {
      setSaveError(null);
      setFieldErrors({});
      setIsDirty(false);
      setStatusMessage('Quiz changes saved.');
      if (updatedQuiz) {
        queryClient.setQueryData(['quiz-detail', quiz.id], updatedQuiz);
        setDraft(buildInitialDraft(updatedQuiz));
      }
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', String(room.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', room.id] });
    },
    onError: (err) => {
      const normalized = toApiError(err);
      setStatusMessage(null);
      setSaveError(normalized.message);
      if (normalized.fieldErrors) {
        setFieldErrors(normalized.fieldErrors);
      }
    },
  });

  const publishMutation = useMutation({
    mutationFn: (published) => quizApi.setPublished(quiz.id, published),
    onSuccess: (summary) => {
      setSaveError(null);
      setConfirmUnpublishOpen(false);
      setStatusMessage(
        summary?.published
          ? summary?.groundingMode === 'GROUNDED'
            ? 'Exam published. AI verified all questions as grounded.'
            : 'Exam published as not grounded — test takers will see an ungrounded notice.'
          : 'Exam moved back to draft.'
      );
      queryClient.setQueryData(['quiz-detail', quiz.id], (prev) =>
        prev
          ? {
              ...prev,
              published: Boolean(summary?.published),
              groundingMode: summary?.groundingMode || prev.groundingMode,
              groundingCheckedAt: summary?.groundingCheckedAt ?? prev.groundingCheckedAt,
            }
          : prev
      );
      queryClient.invalidateQueries({ queryKey: ['quiz-detail', quiz.id] });
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', String(room.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', room.id] });
    },
    onError: (err) => {
      setConfirmUnpublishOpen(false);
      setSaveError(toApiError(err).message);
    },
  });

  const updateField = (name, value) => {
    setDraft((prev) => ({ ...prev, [name]: value }));
    setIsDirty(true);
    setStatusMessage(null);
  };

  const updateQuestionField = (index, field, value) => {
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.map((item, idx) => {
        if (idx !== index) return item;
        if (field === 'questionType') {
          const prevType = item.questionType || 'MULTIPLE_CHOICE';
          const prevDefault = prevType === 'ESSAY' ? 120 : 35;
          const nextDefault = value === 'ESSAY' ? 120 : 35;
          const shouldSyncSeconds = Number(item.expectedTimeSeconds) === prevDefault;
          return {
            ...item,
            questionType: value,
            acceptedAnswers:
              Array.isArray(item.acceptedAnswers) && item.acceptedAnswers.length > 0
                ? item.acceptedAnswers
                : [''],
            expectedTimeSeconds: shouldSyncSeconds ? nextDefault : item.expectedTimeSeconds,
          };
        }
        return { ...item, [field]: value };
      }),
    }));
    setIsDirty(true);
    setStatusMessage(null);
  };

  const handleAddQuestion = (questionType = 'MULTIPLE_CHOICE') => {
    const resolvedType = typeof questionType === 'string' ? questionType : 'MULTIPLE_CHOICE';
    setDraft((prev) => ({
      ...prev,
      questions: [...prev.questions, createBlankQuestion(prev.difficulty, resolvedType)],
    }));
    setIsDirty(true);
    setStatusMessage(null);
  };

  const handleAppendAiQuestions = (aiDraft) => {
    const incoming = (aiDraft?.questions || []).map((q, idx) => {
      const qType = q.questionType || aiDraft?.questionType || 'MULTIPLE_CHOICE';
      return {
        localKey: `ai-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        questionType: qType,
        questionText: q.questionText || '',
        optionA: q.optionA || '',
        optionB: q.optionB || '',
        optionC: q.optionC || '',
        optionD: q.optionD || '',
        correctOption: String(q.correctOption || 'A').toUpperCase(),
        acceptedAnswers:
          Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.length > 0
            ? q.acceptedAnswers
            : [''],
        caseSensitive: Boolean(q.caseSensitive),
        referenceAnswer: q.referenceAnswer || '',
        explanation: q.explanation || '',
        difficulty: q.difficulty || draft.difficulty || 'MEDIUM',
        expectedTimeSeconds: q.expectedTimeSeconds ?? (qType === 'ESSAY' ? 120 : 35),
        groundingStatus: 'UNCHECKED',
        groundingNote: null,
      };
    });
    if (incoming.length === 0) return;

    setDraft((prev) => {
      const incomingIds = Array.isArray(aiDraft?.materialIds)
        ? aiDraft.materialIds.map(Number)
        : aiDraft?.materialId
          ? [Number(aiDraft.materialId)]
          : [];
      const mergedRefs = [...prev.referenceMaterialIds];
      incomingIds.forEach((id) => {
        if (!mergedRefs.includes(id) && mergedRefs.length < 3) {
          mergedRefs.push(id);
        }
      });
      return {
        ...prev,
        groundingMode: mergedRefs.length > 0 ? 'GROUNDED' : prev.groundingMode,
        referenceMaterialIds: mergedRefs,
        questions: [...prev.questions, ...incoming],
      };
    });
    setIsDirty(true);
    setStatusMessage(null);
  };

  const handleRemoveQuestion = (index) => {
    if (draft.questions.length <= 1) return;
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.filter((_, idx) => idx !== index),
    }));
    setIsDirty(true);
    setStatusMessage(null);
  };

  const handleSave = async (event) => {
    event?.preventDefault();
    const errors = validateDraft(draft);
    setFieldErrors(errors);
    setSaveError(null);
    setStatusMessage(null);
    if (Object.keys(errors).length > 0) {
      setSaveError('Please fix the highlighted quiz and question fields before saving.');
      return false;
    }

    try {
      await updateMutation.mutateAsync(toUpdatePayload(draft));
      return true;
    } catch {
      return false;
    }
  };

  const handleTogglePublish = async () => {
    if (quiz.published) {
      setConfirmUnpublishOpen(true);
      return;
    }

    if (isDirty) {
      const errors = validateDraft(draft);
      setFieldErrors(errors);
      if (Object.keys(errors).length > 0) {
        setSaveError('Fix validation errors before publishing your unsaved edits.');
        return;
      }
      try {
        await updateMutation.mutateAsync(toUpdatePayload(draft));
      } catch {
        return;
      }
    }

    publishMutation.mutate(true);
  };

  return {
    draft,
    isDirty,
    fieldErrors,
    saveError,
    setSaveError,
    statusMessage,
    setStatusMessage,
    confirmUnpublishOpen,
    setConfirmUnpublishOpen,
    isSaving: updateMutation.isPending,
    isPublishing: publishMutation.isPending,
    confirmUnpublish: () => publishMutation.mutate(false),
    updateField,
    updateQuestionField,
    handleAddQuestion,
    handleAppendAiQuestions,
    handleRemoveQuestion,
    handleSave,
    handleTogglePublish,
  };
}
