import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Plus, RotateCcw, Save } from 'lucide-react';
import ErrorState from '@/components/ui/ErrorState';
import FormField from '@/components/ui/FormField';
import StatusBadge from '@/components/ui/StatusBadge';
import { toApiError } from '@/lib/httpClient';
import { quizApi } from '../api/quizApi';
import { fromDateTimeLocalValue } from '../utils/deadlineUtils';
import AiQuestionAssistPanel from './AiQuestionAssistPanel';
import QuestionEditorCard from './QuestionEditorCard';

const DIFFICULTY_DEFAULT_SECONDS = {
  EASY: 20,
  MEDIUM: 35,
  HARD: 50,
};

const TIME_LIMIT_PRESETS = [10, 15, 20, 30, 45, 60];

function createEmptyQuestion(difficulty = 'MEDIUM', questionType = 'MULTIPLE_CHOICE') {
  const defaultSec =
    questionType === 'ESSAY' ? 120 : DIFFICULTY_DEFAULT_SECONDS[difficulty] || 35;
  return {
    localKey: `manual-q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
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
    difficulty,
    expectedTimeSeconds: defaultSec,
  };
}

function formatTotalExpectedTime(totalSeconds) {
  if (!totalSeconds || totalSeconds <= 0) return '0s';
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  if (mins === 0) return `${secs}s`;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

export default function ManualQuizBuilder({
  room,
  materials = [],
  preselectedMaterialId = null,
  onGoToMaterials,
  onCreated,
}) {
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [referenceMaterialIds, setReferenceMaterialIds] = useState(() =>
    preselectedMaterialId ? [Number(preselectedMaterialId)] : []
  );
  const [difficulty, setDifficulty] = useState('MEDIUM');
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(20);
  const [publishImmediately, setPublishImmediately] = useState(false);
  const [allowRetake, setAllowRetake] = useState(false);
  const [deadlineLocal, setDeadlineLocal] = useState('');
  const [questions, setQuestions] = useState(() => [createEmptyQuestion('MEDIUM')]);
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState(null);

  const totalExpectedSeconds = useMemo(
    () =>
      questions.reduce(
        (sum, q) => sum + (Number.isFinite(Number(q.expectedTimeSeconds)) ? Number(q.expectedTimeSeconds) : 0),
        0
      ),
    [questions]
  );

  const questionTypeCounts = useMemo(() => {
    const counts = { MULTIPLE_CHOICE: 0, IDENTIFICATION: 0, ESSAY: 0 };
    questions.forEach((q) => {
      const t = q.questionType || 'MULTIPLE_CHOICE';
      if (counts[t] !== undefined) counts[t] += 1;
    });
    return counts;
  }, [questions]);

  const createMutation = useMutation({
    mutationFn: (payload) => quizApi.createManualQuiz(room.id, payload),
    onSuccess: (created) => {
      setApiError(null);
      setFieldErrors({});
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', String(room.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', room.id] });
      if (created?.id) {
        queryClient.setQueryData(['quiz-detail', created.id], created);
        onCreated?.(created);
      }
    },
    onError: (err) => {
      const normalized = toApiError(err);
      setApiError(normalized);
      if (normalized.fieldErrors && Object.keys(normalized.fieldErrors).length > 0) {
        setFieldErrors((prev) => ({ ...prev, ...normalized.fieldErrors }));
      }
    },
  });

  const handleQuestionFieldChange = (index, field, value) => {
    setQuestions((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        if (field === 'questionType') {
          const prevType = item.questionType || 'MULTIPLE_CHOICE';
          const prevDefault =
            prevType === 'ESSAY' ? 120 : DIFFICULTY_DEFAULT_SECONDS[item.difficulty] || 35;
          const nextDefault =
            value === 'ESSAY' ? 120 : DIFFICULTY_DEFAULT_SECONDS[item.difficulty] || 35;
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
        if (field === 'difficulty') {
          const isEssay = (item.questionType || 'MULTIPLE_CHOICE') === 'ESSAY';
          const previousDefault = isEssay ? 120 : DIFFICULTY_DEFAULT_SECONDS[item.difficulty] || 35;
          const nextDefault = isEssay ? 120 : DIFFICULTY_DEFAULT_SECONDS[value] || 35;
          const shouldSyncSeconds = Number(item.expectedTimeSeconds) === previousDefault;
          return {
            ...item,
            difficulty: value,
            expectedTimeSeconds: shouldSyncSeconds ? nextDefault : item.expectedTimeSeconds,
          };
        }
        return { ...item, [field]: value };
      })
    );
    const errKey = `questions[${index}].${field}`;
    if (fieldErrors[errKey]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[errKey];
        return next;
      });
    }
  };

  const handleAddQuestion = (questionType = 'MULTIPLE_CHOICE') => {
    setQuestions((prev) => [...prev, createEmptyQuestion(difficulty, questionType)]);
  };

  const handleRemoveQuestion = (index) => {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, idx) => idx !== index));
    setFieldErrors({});
  };

  const handleDuplicateQuestion = (index) => {
    setQuestions((prev) => {
      const source = prev[index];
      if (!source) return prev;
      const copy = {
        ...source,
        localKey: `manual-q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      };
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
  };

  const handleMoveQuestion = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= questions.length) return;
    setQuestions((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
    setFieldErrors({});
  };

  const handleApplyDifficultyToAll = () => {
    const defaultSecs = DIFFICULTY_DEFAULT_SECONDS[difficulty] || 35;
    setQuestions((prev) =>
      prev.map((q) => ({
        ...q,
        difficulty,
        expectedTimeSeconds: defaultSecs,
      }))
    );
  };

  const handleResetForm = () => {
    setTitle('');
    setDescription('');
    setReferenceMaterialIds([]);
    setDifficulty('MEDIUM');
    setTimeLimitMinutes(20);
    setPublishImmediately(false);
    setAllowRetake(false);
    setDeadlineLocal('');
    setQuestions([createEmptyQuestion('MEDIUM')]);
    setFieldErrors({});
    setApiError(null);
  };

  const validateAndSubmit = (event) => {
    event?.preventDefault();
    const errors = {};
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    const parsedMinutes = Number(timeLimitMinutes);

    if (!trimmedTitle) {
      errors.title = 'Exam title is required.';
    } else if (trimmedTitle.length > 255) {
      errors.title = 'Title must be at most 255 characters.';
    }

    if (trimmedDescription.length > 2000) {
      errors.description = 'Description must be at most 2000 characters.';
    }

    if (!Number.isInteger(parsedMinutes) || parsedMinutes < 1 || parsedMinutes > 180) {
      errors.timeLimitMinutes = 'Time limit must be between 1 and 180 minutes.';
    }

    if (!questions.length) {
      errors.questions = 'Exam must contain at least one question.';
    }

    questions.forEach((q, idx) => {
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
      const secs = Number(q.expectedTimeSeconds);
      if (!Number.isInteger(secs) || secs < 5 || secs > 1200) {
        errors[`questions[${idx}].expectedTimeSeconds`] =
          'Expected time must be between 5 and 1200 seconds.';
      }
    });

    setFieldErrors(errors);
    setApiError(null);
    if (Object.keys(errors).length > 0) {
      return;
    }

    createMutation.mutate({
      title: trimmedTitle,
      description: trimmedDescription || null,
      materialId: referenceMaterialIds[0] ?? null,
      referenceMaterialIds: referenceMaterialIds.slice(0, 3),
      difficulty,
      timeLimitMinutes: parsedMinutes,
      publishImmediately,
      allowRetake,
      deadlineAt: fromDateTimeLocalValue(deadlineLocal),
      questions: questions.map((q) => {
        const qType = q.questionType || 'MULTIPLE_CHOICE';
        const cleanedAccepted = (q.acceptedAnswers || [])
          .map((a) => String(a || '').trim())
          .filter(Boolean);
        return {
          questionType: qType,
          questionText: q.questionText.trim(),
          optionA: qType === 'MULTIPLE_CHOICE' ? q.optionA.trim() : null,
          optionB: qType === 'MULTIPLE_CHOICE' ? q.optionB.trim() : null,
          optionC: qType === 'MULTIPLE_CHOICE' ? q.optionC.trim() : null,
          optionD: qType === 'MULTIPLE_CHOICE' ? q.optionD.trim() : null,
          correctOption:
            qType === 'MULTIPLE_CHOICE' ? String(q.correctOption || 'A').toUpperCase() : null,
          acceptedAnswers: qType === 'IDENTIFICATION' ? cleanedAccepted : null,
          caseSensitive: qType === 'IDENTIFICATION' ? Boolean(q.caseSensitive) : false,
          referenceAnswer:
            qType === 'ESSAY' ? String(q.referenceAnswer || '').trim() || null : null,
          explanation: q.explanation.trim() || null,
          difficulty: q.difficulty || difficulty,
          expectedTimeSeconds: Number(q.expectedTimeSeconds),
        };
      }),
    });
  };

  return (
    <form
      onSubmit={validateAndSubmit}
      noValidate
      className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]"
    >
      <div className="space-y-6">
        {apiError ? (
          <ErrorState
            title="Could not save manual exam"
            message={apiError.message}
          />
        ) : null}

        {Object.keys(fieldErrors).length > 0 && !apiError ? (
          <div
            role="alert"
            className="rounded-[12px] border border-[#ef4444]/30 bg-[#fff1f2] px-4 py-3 text-[14px] font-medium text-[#b91c1c]"
          >
            Please fill in all required exam details and question fields highlighted below.
          </div>
        ) : null}

        {/* Combined Top Card: AI Question Generator + Exam Details & Settings */}
        <section className="space-y-5 rounded-[16px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)]">
          <div>
            <h2 className="text-[18px] font-semibold text-[#142543]">
              Exam details &amp; AI generator
            </h2>
            <p className="mt-0.5 text-[13px] text-[#64748b]">
              Generate Multiple Choice, Identification, or Essay questions from up to 3 room materials, and configure your exam settings in one place.
            </p>
          </div>

          <AiQuestionAssistPanel
            roomId={room.id}
            materials={materials}
            selectedMaterialIds={referenceMaterialIds}
            onChangeSelectedMaterials={(nextIds) => {
              setReferenceMaterialIds(nextIds.slice(0, 3));
              if (fieldErrors.referenceMaterialIds) {
                setFieldErrors((prev) => ({ ...prev, referenceMaterialIds: '' }));
              }
            }}
            difficulty={difficulty}
            onGoToMaterials={onGoToMaterials}
            onQuestionsGenerated={(aiDraft) => {
              const incoming = (aiDraft?.questions || []).map((q, idx) => {
                const qType = q.questionType || aiDraft?.questionType || 'MULTIPLE_CHOICE';
                return {
                  localKey: `ai-q-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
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
                  difficulty: q.difficulty || difficulty || 'MEDIUM',
                  expectedTimeSeconds: q.expectedTimeSeconds ?? (qType === 'ESSAY' ? 120 : 35),
                };
              });
              if (incoming.length === 0) return;

              if (!title.trim() && aiDraft?.suggestedTitle) {
                setTitle(aiDraft.suggestedTitle);
              }
              if (!description.trim() && aiDraft?.suggestedDescription) {
                setDescription(aiDraft.suggestedDescription);
              }
              const incomingIds = Array.isArray(aiDraft?.materialIds)
                ? aiDraft.materialIds.map(Number)
                : aiDraft?.materialId
                  ? [Number(aiDraft.materialId)]
                  : [];
              if (incomingIds.length > 0) {
                setReferenceMaterialIds((prev) => {
                  const next = [...prev];
                  incomingIds.forEach((id) => {
                    if (!next.includes(id) && next.length < 3) next.push(id);
                  });
                  return next;
                });
              }
              setQuestions((prev) => {
                const isSingleUntouchedBlank =
                  prev.length === 1 &&
                  !String(prev[0].questionText || '').trim() &&
                  !String(prev[0].optionA || '').trim();
                return isSingleUntouchedBlank ? incoming : [...prev, ...incoming];
              });
            }}
          />

          <FormField
            label="Exam title"
            name="manual-quiz-title"
            placeholder="e.g., Midterm Assessment: Operating Systems"
            required
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              if (fieldErrors.title) setFieldErrors((prev) => ({ ...prev, title: '' }));
            }}
            error={fieldErrors.title}
            helperText="Up to 255 characters."
          />

          <div>
            <label
              htmlFor="manual-quiz-description"
              className="mb-1.5 block text-[12px] leading-[1.45] font-semibold text-[#64748b]"
            >
              Description &amp; instructions (optional)
            </label>
            <textarea
              id="manual-quiz-description"
              rows={2}
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
                if (fieldErrors.description) setFieldErrors((prev) => ({ ...prev, description: '' }));
              }}
              placeholder="Coverage notes, allowed references, or instructions shown before starting"
              className="w-full rounded-[12px] border border-[#e2e8f0] bg-white px-3.5 py-2.5 text-[14px] text-[#142543] transition outline-none placeholder:text-[#64748b] focus:border-[#2563eb] focus:ring-2 focus:ring-[#eff6ff]"
            />
            {fieldErrors.description ? (
              <p className="mt-1 text-[12px] font-semibold text-[#b91c1c]">{fieldErrors.description}</p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FormField
                select
                label="Default difficulty"
                name="manual-quiz-difficulty"
                value={difficulty}
                onChange={(event) => setDifficulty(event.target.value)}
              >
                <option value="EASY">Easy (20s baseline)</option>
                <option value="MEDIUM">Medium (35s baseline)</option>
                <option value="HARD">Hard (50s baseline)</option>
              </FormField>
              <button
                type="button"
                onClick={handleApplyDifficultyToAll}
                className="text-[12px] font-semibold text-[#2563eb] hover:underline"
              >
                Apply {difficulty.toLowerCase()} difficulty to all {questions.length} question
                {questions.length === 1 ? '' : 's'}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <FormField
              label="Time limit (minutes)"
              name="manual-quiz-timeLimitMinutes"
              type="number"
              min={1}
              max={180}
              required
              value={timeLimitMinutes}
              onChange={(event) => {
                setTimeLimitMinutes(event.target.value);
                if (fieldErrors.timeLimitMinutes) {
                  setFieldErrors((prev) => ({ ...prev, timeLimitMinutes: '' }));
                }
              }}
              error={fieldErrors.timeLimitMinutes}
              helperText="1 to 180 minutes"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] text-[#64748b]">Quick timer:</span>
              {TIME_LIMIT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTimeLimitMinutes(preset)}
                  className={`rounded-[8px] border px-2.5 py-1 text-[12px] font-semibold transition ${
                    Number(timeLimitMinutes) === preset
                      ? 'border-[#2563eb] bg-[#eff6ff] text-[#2563eb]'
                      : 'border-[#e2e8f0] bg-[#f8fafc] text-[#64748b] hover:text-[#142543]'
                  }`}
                >
                  {preset}m
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <FormField
              label="Deadline date & time (optional)"
              name="manual-quiz-deadlineAt"
              type="datetime-local"
              value={deadlineLocal}
              onChange={(event) => setDeadlineLocal(event.target.value)}
              helperText="Leave empty if there is no submission deadline."
            />
            {deadlineLocal ? (
              <button
                type="button"
                onClick={() => setDeadlineLocal('')}
                className="text-[12px] font-semibold text-[#64748b] hover:text-[#142543] hover:underline"
              >
                Clear deadline
              </button>
            ) : null}
          </div>

          <div className="space-y-2.5">
            <label className="flex items-center gap-2.5 text-[14px] text-[#142543]">
              <input
                type="checkbox"
                checked={publishImmediately}
                onChange={(event) => setPublishImmediately(event.target.checked)}
                className="h-4 w-4 rounded border-[#e2e8f0] text-[#2563eb] focus:ring-[#eff6ff]"
              />
              Publish immediately to test takers
            </label>

            <label className="flex items-center gap-2.5 text-[14px] text-[#142543]">
              <input
                type="checkbox"
                checked={allowRetake}
                onChange={(event) => setAllowRetake(event.target.checked)}
                className="h-4 w-4 rounded border-[#e2e8f0] text-[#2563eb] focus:ring-[#eff6ff]"
              />
              Allow retakes (otherwise taken once unless reopened)
            </label>
          </div>
        </section>

        {/* Questions Builder */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[18px] font-semibold text-[#142543]">
                Questions ({questions.length})
              </h2>
              <p className="text-[13px] text-[#64748b]">
                Mix Multiple Choice, Identification (with multiple accepted answers), and Proctor-checked Essay items.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleAddQuestion('MULTIPLE_CHOICE')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[12px] border border-[#e2e8f0] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#2563eb] transition hover:bg-[#eff6ff]"
              >
                <Plus className="h-4 w-4" />
                Add question
              </button>
              <button
                type="button"
                onClick={() => handleAddQuestion('IDENTIFICATION')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[12px] border border-[#e2e8f0] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#0f766e] transition hover:bg-[#ecfdf5]"
              >
                <Plus className="h-4 w-4" />
                Add identification
              </button>
              <button
                type="button"
                onClick={() => handleAddQuestion('ESSAY')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[12px] border border-[#e2e8f0] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#7c3aed] transition hover:bg-[#f5f3ff]"
              >
                <Plus className="h-4 w-4" />
                Add essay
              </button>
            </div>
          </div>

          <div className="space-y-5">
            {questions.map((question, index) => (
              <QuestionEditorCard
                key={question.localKey}
                question={question}
                index={index}
                totalQuestions={questions.length}
                fieldErrors={fieldErrors}
                onChangeField={handleQuestionFieldChange}
                onRemove={handleRemoveQuestion}
                onDuplicate={handleDuplicateQuestion}
                onMoveUp={(idx) => handleMoveQuestion(idx, -1)}
                onMoveDown={(idx) => handleMoveQuestion(idx, 1)}
              />
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => handleAddQuestion('MULTIPLE_CHOICE')}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-dashed border-[#cbd5e1] bg-white py-3 text-[13px] font-semibold text-[#2563eb] transition hover:border-[#2563eb] hover:bg-[#eff6ff]/60"
            >
              <Plus className="h-4 w-4" />
              Add multiple choice
            </button>
            <button
              type="button"
              onClick={() => handleAddQuestion('IDENTIFICATION')}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-dashed border-[#cbd5e1] bg-white py-3 text-[13px] font-semibold text-[#0f766e] transition hover:border-[#0d9488] hover:bg-[#ecfdf5]/60"
            >
              <Plus className="h-4 w-4" />
              Add identification
            </button>
            <button
              type="button"
              onClick={() => handleAddQuestion('ESSAY')}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-dashed border-[#cbd5e1] bg-white py-3 text-[13px] font-semibold text-[#7c3aed] transition hover:border-[#7c3aed] hover:bg-[#f5f3ff]/60"
            >
              <Plus className="h-4 w-4" />
              Add essay
            </button>
          </div>
        </section>
      </div>

      {/* Live summary & save sidebar */}
      <aside className="space-y-4">
        <div className="sticky top-24 space-y-5 rounded-[16px] border border-[#e2e8f0] bg-[#fffdf9] p-6 shadow-[var(--shadow-soft-card)]">
          <div>
            <p className="text-[12px] font-semibold tracking-wider text-[#64748b] uppercase">
              Manual exam summary
            </p>
            <h3 className="mt-1 text-[20px] font-semibold text-[#142543]">
              {title.trim() || 'Untitled manual exam'}
            </h3>
            <p className="mt-0.5 text-[13px] text-[#64748b]">
              {room?.joinCode ? `${room.joinCode} · ` : ''}
              {room?.title}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={publishImmediately ? 'Published' : 'Draft'} />
            <span className="rounded-[8px] bg-[#eff6ff] px-2.5 py-1 text-[12px] font-semibold text-[#2563eb]">
              Manual authoring
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
            {questionTypeCounts.MULTIPLE_CHOICE > 0 ? (
              <span className="rounded-[8px] bg-[#eff6ff] px-2 py-1 text-[#2563eb]">
                {questionTypeCounts.MULTIPLE_CHOICE} MCQ
              </span>
            ) : null}
            {questionTypeCounts.IDENTIFICATION > 0 ? (
              <span className="rounded-[8px] bg-[#ecfdf5] px-2 py-1 text-[#0f766e]">
                {questionTypeCounts.IDENTIFICATION} Identification
              </span>
            ) : null}
            {questionTypeCounts.ESSAY > 0 ? (
              <span className="rounded-[8px] bg-[#f5f3ff] px-2 py-1 text-[#7c3aed]">
                {questionTypeCounts.ESSAY} Essay
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-3 gap-3 rounded-[12px] border border-[#e2e8f0] bg-white p-4">
            <div>
              <p className="text-[18px] font-semibold text-[#142543]">{questions.length}</p>
              <p className="text-[11px] font-semibold text-[#64748b]">Questions</p>
            </div>
            <div>
              <p className="text-[18px] font-semibold text-[#142543]">{timeLimitMinutes || 20}m</p>
              <p className="text-[11px] font-semibold text-[#64748b]">Time limit</p>
            </div>
            <div>
              <p className="text-[18px] font-semibold text-[#142543]">
                {formatTotalExpectedTime(totalExpectedSeconds)}
              </p>
              <p className="text-[11px] font-semibold text-[#64748b]">Pace sum</p>
            </div>
          </div>

          <p className="rounded-[12px] border border-[#0d9488]/25 bg-[#ecfdf5] p-3.5 text-[12px] leading-[1.45] text-[#0f766e]">
            {referenceMaterialIds.length > 0
              ? `AI automatically checks grounding against ${referenceMaterialIds.length} attached material${referenceMaterialIds.length === 1 ? '' : 's'} when published.`
              : 'No room materials attached — AI will mark this exam as not grounded on publish so test takers are informed.'}
          </p>

          <div className="space-y-2.5">
            <button
              type="submit"
              disabled={createMutation.isPending}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-[12px] px-4 py-2.5 text-[14px] font-semibold text-white transition disabled:opacity-60 ${
                publishImmediately
                  ? 'bg-[#0d9488] hover:bg-[#0f766e]'
                  : 'bg-[#2563eb] hover:bg-[#1e3a8a]'
              }`}
            >
              {createMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : publishImmediately ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {createMutation.isPending
                ? 'Saving exam...'
                : publishImmediately
                  ? 'Create & publish exam'
                  : 'Save manual exam'}
            </button>

            <button
              type="button"
              disabled={createMutation.isPending}
              onClick={handleResetForm}
              className="inline-flex w-full items-center justify-center gap-2 rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2 text-[13px] font-semibold text-[#64748b] transition hover:bg-[#f8fafc] hover:text-[#142543] disabled:opacity-60"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset form
            </button>
          </div>
        </div>
      </aside>
    </form>
  );
}
