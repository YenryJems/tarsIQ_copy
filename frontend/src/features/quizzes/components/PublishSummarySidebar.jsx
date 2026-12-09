import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import StatusBadge from '@/components/ui/StatusBadge';
import { formatDeadlineLabel, fromDateTimeLocalValue, isPastDeadline } from '../utils/deadlineUtils';

export default function PublishSummarySidebar({
  room,
  quiz,
  draft,
  isDirty,
  isSaving,
  isPublishing,
  isCheckingGrounding = false,
  isDeleting = false,
  onCheckGrounding,
  onTogglePublish,
  onSave,
  onDeleteQuiz,
}) {
  const [armedDelete, setArmedDelete] = useState(false);

  useEffect(() => {
    setArmedDelete(false);
  }, [quiz?.id]);

  useEffect(() => {
    if (!armedDelete) return undefined;
    const timer = window.setTimeout(() => setArmedDelete(false), 6000);
    return () => window.clearTimeout(timer);
  }, [armedDelete]);
  return (
    <aside className="space-y-4">
      <div className="sticky top-24 space-y-5 rounded-[16px] border border-[#e2e8f0] bg-[#fffdf9] p-6 shadow-[var(--shadow-soft-card)]">
        <div>
          <p className="text-[12px] font-semibold tracking-wider text-[#64748b] uppercase">
            Warm publish summary
          </p>
          <h2 className="mt-1 text-[20px] font-semibold text-[#142543]">
            {draft.title.trim() || 'Untitled exam'}
          </h2>
          <p className="mt-0.5 text-[13px] text-[#64748b]">
            {room?.joinCode ? `${room.joinCode} · ` : ''}
            {room?.title}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={quiz.published ? 'Published' : 'Draft'} />
          <span
            className={`inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 text-[12px] font-semibold ${
              draft.allowRetake
                ? 'bg-[#eff6ff] text-[#2563eb]'
                : 'bg-[#f8fafc] text-[#64748b]'
            }`}
          >
            {draft.allowRetake ? (
              <>
                <RotateCcw className="h-3 w-3" />
                Reopened (retakes)
              </>
            ) : (
              <>
                <Lock className="h-3 w-3" />
                Single attempt
              </>
            )}
          </span>
          {isDirty ? (
            <span className="rounded-[8px] bg-[#fffbeb] px-2.5 py-1 text-[12px] font-semibold text-[#1e3a8a]">
              Unsaved edits
            </span>
          ) : null}
        </div>

        {draft.deadlineLocal ? (
          <div
            className={`flex items-center gap-2 rounded-[10px] border px-3 py-2 text-[12px] font-semibold ${
              isPastDeadline(fromDateTimeLocalValue(draft.deadlineLocal))
                ? 'border-[#ef4444]/30 bg-[#fef2f2] text-[#dc2626]'
                : 'border-[#e2e8f0] bg-white text-[#142543]'
            }`}
          >
            <CalendarClock className="h-3.5 w-3.5 shrink-0" />
            <span>
              Deadline: {formatDeadlineLabel(fromDateTimeLocalValue(draft.deadlineLocal))}
            </span>
          </div>
        ) : null}

        <div className="grid grid-cols-3 gap-3 rounded-[12px] border border-[#e2e8f0] bg-white p-4">
          <div>
            <p className="text-[20px] font-semibold text-[#142543]">
              {draft.questions.length}
            </p>
            <p className="text-[11px] font-semibold text-[#64748b]">Questions</p>
          </div>
          <div>
            <p className="text-[20px] font-semibold text-[#142543]">
              {draft.timeLimitMinutes || 20}m
            </p>
            <p className="text-[11px] font-semibold text-[#64748b]">Time limit</p>
          </div>
          <div>
            <p className="text-[20px] font-semibold text-[#142543]">
              {room?.members?.length || 0}
            </p>
            <p className="text-[11px] font-semibold text-[#64748b]">Test takers</p>
          </div>
        </div>

        {(() => {
          const hasAttachedMaterials = (draft.referenceMaterialIds || []).length > 0;
          const ungroundedCount = (draft.questions || []).filter(
            (q) => q.groundingStatus === 'UNGROUNDED'
          ).length;
          const groundedCount = (draft.questions || []).filter(
            (q) => q.groundingStatus === 'GROUNDED'
          ).length;
          const isAiVerifiedGrounded =
            Boolean(quiz.groundingCheckedAt) &&
            !isDirty &&
            quiz.groundingMode === 'GROUNDED' &&
            ungroundedCount === 0 &&
            groundedCount > 0;

          return (
            <div
              className={`space-y-2.5 rounded-[12px] border p-4 text-[12px] ${
                !hasAttachedMaterials
                  ? 'border-[#f59e0b]/35 bg-[#fffbeb] text-[#92400e]'
                  : ungroundedCount > 0
                    ? 'border-[#dc2626]/30 bg-[#fef2f2] text-[#991b1b]'
                    : isAiVerifiedGrounded
                      ? 'border-[#0d9488]/30 bg-[#ecfdf5] text-[#0f766e]'
                      : 'border-[#2563eb]/25 bg-[#eff6ff]/70 text-[#1e3a8a]'
              }`}
            >
              <div className="flex items-center gap-1.5 font-semibold">
                {!hasAttachedMaterials ? (
                  <>
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[#d97706]" />
                    AI Verdict: Not grounded (no materials)
                  </>
                ) : ungroundedCount > 0 ? (
                  <>
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[#dc2626]" />
                    AI Verdict: Not grounded ({ungroundedCount} flagged)
                  </>
                ) : isAiVerifiedGrounded ? (
                  <>
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#0d9488]" />
                    AI Verdict: Grounded ({groundedCount}/{draft.questions.length})
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#2563eb]" />
                    Pending AI grounding check
                  </>
                )}
              </div>
              <p className="leading-[1.45] opacity-90">
                {!hasAttachedMaterials
                  ? 'Attach room materials above to verify grounding. Without materials, test takers will see an ungrounded warning.'
                  : ungroundedCount > 0
                    ? 'AI found questions outside the attached materials. Publishing will warn test takers unless flagged items are updated and re-checked.'
                    : isAiVerifiedGrounded
                      ? 'AI verified all questions against your attached room materials.'
                      : 'Material grounding is decided automatically by AI when you publish or run a check now.'}
              </p>
              {hasAttachedMaterials && onCheckGrounding ? (
                <button
                  type="button"
                  disabled={isCheckingGrounding || isSaving || isPublishing}
                  onClick={onCheckGrounding}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-current/25 bg-white px-3 py-1.5 text-[12px] font-semibold transition hover:bg-white/80 disabled:opacity-60"
                >
                  {isCheckingGrounding ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Checking grounding...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Run AI grounding check
                    </>
                  )}
                </button>
              ) : null}
            </div>
          );
        })()}

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={isPublishing || isSaving}
            onClick={onTogglePublish}
            className={`inline-flex w-full items-center justify-center gap-2 rounded-[12px] px-4 py-2.5 text-[14px] font-semibold transition disabled:opacity-60 ${
              quiz.published
                ? 'border border-[#e2e8f0] bg-white text-[#142543] hover:bg-[#f8fafc]'
                : 'bg-[#0d9488] text-white hover:bg-[#0f766e]'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            {quiz.published ? 'Unpublish exam' : 'Publish exam'}
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={onSave}
            className="inline-flex w-full items-center justify-center gap-2 rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#2563eb] transition hover:bg-[#eff6ff] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            Save changes
          </button>

          {onDeleteQuiz ? (
            <div className="border-t border-[#e2e8f0] pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isDeleting || isSaving || isPublishing}
                  aria-label={
                    armedDelete
                      ? `Confirm permanent delete for ${quiz.title}`
                      : `Delete exam ${quiz.title}`
                  }
                  onClick={() => {
                    if (!armedDelete) {
                      setArmedDelete(true);
                      return;
                    }
                    setArmedDelete(false);
                    onDeleteQuiz();
                  }}
                  className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-[12px] px-4 py-2.5 text-[13px] font-semibold transition disabled:opacity-60 ${
                    armedDelete
                      ? 'bg-[#dc2626] text-white shadow-sm hover:bg-[#b91c1c]'
                      : 'border border-[#dc2626]/35 bg-white text-[#b91c1c] hover:bg-[#fef2f2]'
                  }`}
                >
                  <Trash2 className="h-4 w-4" />
                  {isDeleting
                    ? 'Deleting...'
                    : armedDelete
                      ? 'Click again to delete'
                      : 'Delete exam'}
                </button>
                {armedDelete ? (
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => setArmedDelete(false)}
                    className="cursor-pointer rounded-[12px] border border-[#e2e8f0] bg-white px-3 py-2.5 text-[13px] font-semibold text-[#475569] transition hover:bg-[#f8fafc]"
                  >
                    Cancel
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
