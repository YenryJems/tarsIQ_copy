import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarClock,
  ChevronRight,
  Clock,
  Edit3,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import StatusBadge from '@/components/ui/StatusBadge';
import { ToastNotice } from '@/components/ui/ToastNotification';
import { toApiError } from '@/lib/httpClient';
import { quizApi } from '../api/quizApi';
import { formatDeadlineLabel, isPastDeadline } from '../utils/deadlineUtils';
import ManualQuizBuilder from './ManualQuizBuilder';

export default function AiQuizStudioTab({
  room,
  materials = [],
  quizzes = [],
  quizzesLoading = false,
  searchQuery = '',
  preselectedMaterialId = null,
  onOpenEditor,
  onGoToMaterials,
}) {
  const queryClient = useQueryClient();
  const [isCreating, setIsCreating] = useState(Boolean(preselectedMaterialId));
  const [armedDeleteQuizId, setArmedDeleteQuizId] = useState(null);
  const [deletedQuizIds, setDeletedQuizIds] = useState([]);
  const [deleteNotice, setDeleteNotice] = useState(null);
  const [deleteError, setDeleteError] = useState(null);

  useEffect(() => {
    if (preselectedMaterialId) {
      setIsCreating(true);
    }
  }, [preselectedMaterialId]);

  useEffect(() => {
    if (armedDeleteQuizId === null) return undefined;
    const timer = window.setTimeout(() => setArmedDeleteQuizId(null), 6000);
    return () => window.clearTimeout(timer);
  }, [armedDeleteQuizId]);

  const deleteQuizMutation = useMutation({
    mutationFn: ({ quizId }) => quizApi.deleteQuiz(quizId),
    onSuccess: (_, variables) => {
      const removedId = Number(variables.quizId);
      setDeletedQuizIds((prev) => (prev.includes(removedId) ? prev : [...prev, removedId]));
      setArmedDeleteQuizId(null);
      setDeleteError(null);
      setDeleteNotice(`Deleted "${variables.title || 'exam'}" and all associated attempts.`);
      queryClient.setQueryData(['room-quizzes', String(room.id)], (old) =>
        Array.isArray(old) ? old.filter((item) => Number(item.id) !== removedId) : old
      );
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', String(room.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', room.id] });
      queryClient.invalidateQueries({ queryKey: ['room-attempts', String(room.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-attempts', room.id] });
    },
    onError: (err) => {
      setDeleteNotice(null);
      setDeleteError(toApiError(err).message);
    },
  });

  const filteredQuizzes = useMemo(() => {
    const visible = (quizzes || []).filter((item) => !deletedQuizIds.includes(Number(item.id)));
    const q = searchQuery.trim().toLowerCase();
    if (!q) return visible;
    return visible.filter(
      (item) =>
        String(item.title || '').toLowerCase().includes(q) ||
        String(item.materialFilename || '').toLowerCase().includes(q)
    );
  }, [quizzes, deletedQuizIds, searchQuery]);

  if (isCreating) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-[28px] leading-[1.2] font-bold tracking-tight text-[#142543] sm:text-[32px]">
              Create exam
            </h1>
            <p className="mt-1 text-[14px] text-[#64748b]">
              Build manually, generate questions with AI from room files, or combine both.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsCreating(false)}
            className="inline-flex cursor-pointer items-center gap-2 self-start rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#142543] transition hover:bg-[#f8fafc] sm:self-auto"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to exams
          </button>
        </div>

        <ManualQuizBuilder
          room={room}
          materials={materials}
          preselectedMaterialId={preselectedMaterialId}
          onGoToMaterials={onGoToMaterials}
          onCreated={(created) => {
            setIsCreating(false);
            if (created?.id) {
              onOpenEditor?.(created.id);
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ToastNotice message={deleteNotice} type="success" triggerKey={deleteNotice} />
      <ToastNotice message={deleteError} type="error" triggerKey={deleteError} />
      {/* Clean Header + Prominent Create Exam CTA */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[28px] leading-[1.2] font-bold tracking-tight text-[#142543] sm:text-[32px]">
            Exam studio
          </h1>
          <p className="mt-1 text-[14px] text-[#64748b]">
            {filteredQuizzes.length} exam{filteredQuizzes.length === 1 ? '' : 's'} in {room?.title || 'this room'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsCreating(true)}
          className="inline-flex cursor-pointer items-center justify-center gap-2 self-start rounded-[14px] bg-[#2563eb] px-6 py-3.5 text-[15px] font-semibold text-white shadow-sm transition hover:bg-[#1e3a8a] sm:self-auto"
        >
          <Plus className="h-5 w-5" />
          Create exam
        </button>
      </div>

      {/* Wide Horizontal Room Exam Bars */}
      {quizzesLoading ? (
        <LoadingState message="Loading room exams..." variant="cards" />
      ) : filteredQuizzes.length === 0 ? (
        <EmptyState
          title={quizzes.length ? 'No matching exams' : 'No exams yet'}
          message={
            quizzes.length
              ? 'Try clearing your search filter.'
              : 'Click Create exam above to build a manual or AI-assisted exam.'
          }
          actionLabel={!quizzes.length ? 'Create exam' : undefined}
          onAction={!quizzes.length ? () => setIsCreating(true) : undefined}
        />
      ) : (
        <div className="space-y-3" role="list" aria-label="Room exams">
          {filteredQuizzes.map((quiz) => {
            const deadlineLabel = formatDeadlineLabel(quiz.deadlineAt);
            const expired = isPastDeadline(quiz.deadlineAt);
            const isArmed = Number(armedDeleteQuizId) === Number(quiz.id);

            return (
              <div
                key={quiz.id}
                role="listitem"
                className="flex flex-col justify-between gap-4 rounded-[14px] border border-[#e2e8f0] bg-white px-5 py-4 shadow-[var(--shadow-soft-card)] transition hover:border-[#2563eb]/40 sm:flex-row sm:items-center"
              >
                {/* Left: Title + Status */}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-[16px] font-semibold text-[#142543]">
                      {quiz.title}
                    </h2>
                    <StatusBadge status={quiz.published ? 'Published' : 'Draft'} variant="chip" />
                    {quiz.allowRetake ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#eff6ff] px-2 py-0.5 text-[11px] font-semibold text-[#2563eb]">
                        <RotateCcw className="h-3 w-3" />
                        Open
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#64748b]">
                    <span>
                      {quiz.questionCount} question{quiz.questionCount === 1 ? '' : 's'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {quiz.timeLimitMinutes ?? 20} min
                    </span>
                    <span>{quiz.difficulty || 'MEDIUM'}</span>
                    {deadlineLabel ? (
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          expired ? 'text-[#dc2626]' : 'text-[#0f766e]'
                        }`}
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                        {expired ? `Closed (${deadlineLabel})` : `Due ${deadlineLabel}`}
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Right: Review & Edit + Double-Click Delete */}
                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => onOpenEditor?.(quiz.id)}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] border border-[#e2e8f0] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#2563eb] transition hover:bg-[#eff6ff]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Review &amp; edit
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>

                  {isArmed ? (
                    <>
                      <button
                        type="button"
                        disabled={deleteQuizMutation.isPending}
                        aria-label={`Confirm permanent delete for ${quiz.title}`}
                        onClick={() =>
                          deleteQuizMutation.mutate({ quizId: quiz.id, title: quiz.title })
                        }
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] bg-[#dc2626] px-3.5 py-2 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#b91c1c] disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {deleteQuizMutation.isPending ? 'Deleting...' : 'Click again to delete'}
                      </button>
                      <button
                        type="button"
                        disabled={deleteQuizMutation.isPending}
                        onClick={() => setArmedDeleteQuizId(null)}
                        className="cursor-pointer rounded-[10px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px] font-semibold text-[#475569] transition hover:bg-[#f8fafc]"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={deleteQuizMutation.isPending}
                      aria-label={`Delete exam ${quiz.title}`}
                      onClick={() => {
                        setDeleteNotice(null);
                        setDeleteError(null);
                        setArmedDeleteQuizId(quiz.id);
                      }}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] border border-[#dc2626]/35 bg-white px-3 py-2 text-[13px] font-semibold text-[#b91c1c] transition hover:bg-[#fef2f2] disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
