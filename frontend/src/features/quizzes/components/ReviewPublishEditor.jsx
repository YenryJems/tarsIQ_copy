import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus } from 'lucide-react';
import { toApiError } from '@/lib/httpClient';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import EmptyState from '@/components/ui/EmptyState';
import ErrorState from '@/components/ui/ErrorState';
import FormField from '@/components/ui/FormField';
import LoadingState from '@/components/ui/LoadingState';
import { ToastNotice } from '@/components/ui/ToastNotification';
import { quizApi } from '../api/quizApi';
import { useQuizDraftEditor } from '../hooks/useQuizDraftEditor';
import AiQuestionAssistPanel from './AiQuestionAssistPanel';
import PublishSummarySidebar from './PublishSummarySidebar';
import QuestionEditorCard from './QuestionEditorCard';

function ReviewPublishEditorForm({ room, materials = [], quiz, onBackToStudio }) {
  const queryClient = useQueryClient();
  const {
    draft,
    isDirty,
    fieldErrors,
    saveError,
    setSaveError,
    statusMessage,
    setStatusMessage,
    confirmUnpublishOpen,
    setConfirmUnpublishOpen,
    isSaving,
    isPublishing,
    confirmUnpublish,
    updateField,
    updateQuestionField,
    handleAddQuestion,
    handleAppendAiQuestions,
    handleRemoveQuestion,
    handleSave,
    handleTogglePublish,
  } = useQuizDraftEditor({ room, quiz });

  const checkGroundingMutation = useMutation({
    mutationFn: () => quizApi.checkQuizGrounding(quiz.id),
    onSuccess: (updated) => {
      setSaveError(null);
      setStatusMessage(
        updated?.groundingMode === 'GROUNDED'
          ? 'AI grounding check complete — all questions verified.'
          : 'AI grounding check complete — some questions are not grounded in room materials.'
      );
      queryClient.setQueryData(['quiz-detail', quiz.id], updated);
      queryClient.setQueryData(['quiz-detail', String(quiz.id)], updated);
      queryClient.invalidateQueries({ queryKey: ['quiz-detail', quiz.id] });
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', String(room?.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', room?.id] });
    },
    onError: (err) => {
      setStatusMessage(null);
      setSaveError(toApiError(err).message);
    },
  });

  const deleteQuizMutation = useMutation({
    mutationFn: () => quizApi.deleteQuiz(quiz.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', String(room?.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', room?.id] });
      queryClient.invalidateQueries({ queryKey: ['room-attempts', String(room?.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-attempts', room?.id] });
      onBackToStudio?.();
    },
    onError: (err) => {
      setStatusMessage(null);
      setSaveError(toApiError(err).message);
    },
  });

  return (
    <div className="space-y-8">
      <ToastNotice message={statusMessage} type="success" triggerKey={statusMessage} />
      <ToastNotice message={saveError} type="error" triggerKey={saveError} />
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[28px] leading-[1.25] font-bold tracking-tight text-[#142543] sm:text-[32px]">
            Ready when you are.
          </h1>
          <p className="mt-1 text-[14px] leading-[1.45] text-[#64748b]">
            Edit questions, configure the exam timer, and publish when ready.
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToStudio}
          className="inline-flex cursor-pointer items-center gap-2 self-start rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#142543] transition hover:bg-[#f8fafc] sm:self-auto"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to exams
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <form onSubmit={handleSave} noValidate className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#e2e8f0] bg-white px-5 py-4 shadow-[var(--shadow-soft-card)]">
            <span className="text-[14px] font-semibold text-[#142543]">
              {draft.questions.length} question{draft.questions.length === 1 ? '' : 's'} in exam
            </span>
            <span className="text-[12px] font-medium text-[#64748b]">
              Answer keys and explanations stay hidden from test takers.
            </span>
          </div>

          <section className="space-y-4 rounded-[16px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)]">
            <h2 className="text-[18px] font-semibold text-[#142543]">
              Exam details &amp; AI generator
            </h2>

            <AiQuestionAssistPanel
              roomId={room?.id}
              materials={materials}
              selectedMaterialIds={draft.referenceMaterialIds || []}
              onChangeSelectedMaterials={(nextIds) =>
                updateField('referenceMaterialIds', nextIds.slice(0, 3))
              }
              difficulty={draft.difficulty}
              onQuestionsGenerated={handleAppendAiQuestions}
            />

            <FormField
              label="Exam title"
              name="quiz-title"
              required
              value={draft.title}
              onChange={(event) => updateField('title', event.target.value)}
              error={fieldErrors.title}
            />

            <div>
              <label
                htmlFor="quiz-description"
                className="mb-1.5 block text-[12px] leading-[1.45] font-semibold text-[#64748b]"
              >
                Description (optional)
              </label>
              <textarea
                id="quiz-description"
                rows={2}
                value={draft.description}
                onChange={(event) => updateField('description', event.target.value)}
                placeholder="Notes or coverage instructions for test takers"
                className="w-full rounded-[12px] border border-[#e2e8f0] bg-white px-3.5 py-2.5 text-[14px] text-[#142543] transition outline-none placeholder:text-[#64748b] focus:border-[#2563eb] focus:ring-2 focus:ring-[#eff6ff]"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                select
                label="Difficulty"
                name="quiz-difficulty"
                value={draft.difficulty}
                onChange={(event) => updateField('difficulty', event.target.value)}
              >
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </FormField>

              <FormField
                label="Time limit (minutes)"
                name="quiz-timeLimitMinutes"
                type="number"
                min={1}
                max={180}
                required
                value={draft.timeLimitMinutes}
                onChange={(event) => updateField('timeLimitMinutes', event.target.value)}
                error={fieldErrors.timeLimitMinutes}
                helperText="1 to 180 minutes"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <FormField
                  label="Deadline date & time (optional)"
                  name="quiz-deadlineLocal"
                  type="datetime-local"
                  value={draft.deadlineLocal || ''}
                  onChange={(event) => updateField('deadlineLocal', event.target.value)}
                  helperText="Students cannot submit or retake past this time."
                />
                {draft.deadlineLocal ? (
                  <button
                    type="button"
                    onClick={() => updateField('deadlineLocal', '')}
                    className="text-[12px] font-semibold text-[#64748b] hover:text-[#142543] hover:underline"
                  >
                    Clear deadline
                  </button>
                ) : null}
              </div>

              <div className="flex items-center pt-2 sm:pt-5">
                <label className="flex items-center gap-2.5 text-[14px] font-medium text-[#142543]">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.allowRetake)}
                    onChange={(event) => updateField('allowRetake', event.target.checked)}
                    className="h-4 w-4 rounded border-[#e2e8f0] text-[#2563eb] focus:ring-[#eff6ff]"
                  />
                  Allow retakes (reopen exam for test takers)
                </label>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[18px] font-semibold text-[#142543]">
                  Questions ({draft.questions.length})
                </h2>
                <p className="text-[13px] text-[#64748b]">
                  At least 1 question is required. Expected seconds guide speed anomaly detection.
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

            {fieldErrors.questions ? (
              <p className="text-[13px] font-semibold text-[#b91c1c]">{fieldErrors.questions}</p>
            ) : null}

            <div className="space-y-5">
              {draft.questions.map((question, index) => (
                <QuestionEditorCard
                  key={question.localKey}
                  question={question}
                  index={index}
                  totalQuestions={draft.questions.length}
                  fieldErrors={fieldErrors}
                  onChangeField={updateQuestionField}
                  onRemove={handleRemoveQuestion}
                />
              ))}
            </div>
          </section>
        </form>

        <PublishSummarySidebar
          room={room}
          quiz={quiz}
          draft={draft}
          isDirty={isDirty}
          isSaving={isSaving}
          isPublishing={isPublishing}
          isCheckingGrounding={checkGroundingMutation.isPending}
          isDeleting={deleteQuizMutation.isPending}
          onCheckGrounding={async () => {
            if (isDirty) {
              const ok = await handleSave();
              if (!ok) return;
            }
            checkGroundingMutation.mutate();
          }}
          onTogglePublish={handleTogglePublish}
          onSave={handleSave}
          onDeleteQuiz={() => deleteQuizMutation.mutate()}
        />
      </div>

      <ConfirmDialog
        open={confirmUnpublishOpen}
        title="Unpublish this exam?"
        message="Test takers in this room will no longer see this exam until you publish it again."
        confirmLabel="Unpublish exam"
        tone="danger"
        loading={isPublishing}
        onClose={() => setConfirmUnpublishOpen(false)}
        onConfirm={confirmUnpublish}
      />
    </div>
  );
}

export default function ReviewPublishEditor({ room, materials = [], quizId, onBackToStudio }) {
  const {
    data: quiz,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['quiz-detail', quizId],
    queryFn: () => quizApi.getQuizById(quizId),
    enabled: Boolean(quizId),
  });

  if (!quizId) {
    return (
      <EmptyState
        title="Select an exam to review"
        message="Choose a generated exam from AI Quiz Studio to edit its questions and publish settings."
        actionLabel="Back to exam studio"
        onAction={onBackToStudio}
      />
    );
  }

  if (isLoading) {
    return <LoadingState message="Loading exam editor..." variant="page" />;
  }

  if (isError) {
    return (
      <ErrorState
        title="Could not load exam"
        message={toApiError(error).message}
        actionLabel="Try again"
        onAction={refetch}
      />
    );
  }

  if (!quiz) {
    return (
      <EmptyState
        title="Exam not found"
        message="This exam could not be loaded."
        actionLabel="Back to exam studio"
        onAction={onBackToStudio}
      />
    );
  }

  const formKey = `${quiz.id}-${quiz.questions?.length ?? 0}-${quiz.title}-${quiz.timeLimitMinutes ?? ''}-${quiz.groundingCheckedAt ?? ''}`;

  return (
    <ReviewPublishEditorForm
      key={formKey}
      room={room}
      materials={materials}
      quiz={quiz}
      onBackToStudio={onBackToStudio}
    />
  );
}
