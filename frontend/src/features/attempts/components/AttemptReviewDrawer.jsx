import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Flag,
  Lock,
  Maximize2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { formatAvgSeconds, formatDurationSeconds } from '../utils/attemptMetrics';
import { ToastNotice } from '@/components/ui/ToastNotification';

function countWords(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function formatSubmittedAt(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

const ANSWER_TYPE_LABELS = {
  MULTIPLE_CHOICE: { label: 'MCQ', badgeClass: 'bg-[#eff6ff] text-[#2563eb]' },
  IDENTIFICATION: { label: 'ID', badgeClass: 'bg-[#ecfdf5] text-[#0f766e]' },
  ESSAY: { label: 'Essay', badgeClass: 'bg-[#f5f3ff] text-[#7c3aed]' },
};

export default function AttemptReviewDrawer({
  attempt,
  metrics,
  examAllowRetake = false,
  isPending = false,
  isReopenPending = false,
  isDeletePending = false,
  isGradingPending = false,
  actionNotice = null,
  noteError = null,
  onClose,
  onClearError,
  onDecision,
  onToggleReopenStudent,
  onDeleteAttempt,
  onGradeAnswer,
}) {
  const [reviewNote, setReviewNote] = useState(attempt?.proctorNote || '');
  const [armedDelete, setArmedDelete] = useState(false);

  useEffect(() => {
    setReviewNote(attempt?.proctorNote || '');
    setArmedDelete(false);
  }, [attempt?.id, attempt?.proctorNote]);

  useEffect(() => {
    if (!armedDelete) return undefined;
    const timer = window.setTimeout(() => setArmedDelete(false), 6000);
    return () => window.clearTimeout(timer);
  }, [armedDelete]);

  useEffect(() => {
    if (!attempt) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [attempt, onClose]);

  if (!attempt) return null;

  const isVerified = attempt.triageStatus === 'VERIFIED';
  const pendingEssays = Number(attempt.pendingManualGradeCount || 0);
  const tabSwitches = metrics?.tabSwitches ?? Number(attempt.totalTabSwitches || 0);
  const fullscreenExits = metrics?.fullscreenExits ?? Number(attempt.totalFullscreenExits || 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-[#142543]/40 backdrop-blur-[2px] transition-opacity"
      />

      {/* Spacious Right Slide-Over Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Review attempt for ${attempt.testTakerName || 'Test Taker'}`}
        className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
      >
        <ToastNotice message={actionNotice} type="success" triggerKey={actionNotice} />
        <ToastNotice message={noteError} type="error" triggerKey={noteError} />
        {/* Sticky Drawer Header */}
        <header className="flex items-start justify-between gap-4 border-b border-[#e2e8f0] px-6 py-6 sm:px-8">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="truncate text-[22px] font-bold tracking-tight text-[#142543]">
                {attempt.testTakerName || 'Test Taker'}
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[12px] font-semibold ${
                  isVerified
                    ? 'bg-[#ecfdf5] text-[#0f766e]'
                    : 'bg-[#fffbeb] text-[#b45309] ring-1 ring-[#f59e0b]/40'
                }`}
              >
                {isVerified ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5" />
                )}
                {isVerified ? 'Verified' : 'Needs watching'}
              </span>
              {metrics?.isFastPace ? (
                <span className="rounded-full bg-[#fef2f2] px-2.5 py-0.5 text-[12px] font-semibold text-[#dc2626]">
                  Fast pace
                </span>
              ) : null}
            </div>
            <p className="truncate text-[13px] text-[#64748b]">
              {attempt.testTakerEmail || '—'} · {formatSubmittedAt(attempt.submittedAt)}
            </p>
          </div>

          <button
            type="button"
            aria-label="Close review panel"
            onClick={onClose}
            className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-[10px] border border-[#e2e8f0] bg-white text-[#64748b] transition hover:bg-[#f8fafc] hover:text-[#142543]"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Scrollable Spacious Body */}
        <div className="flex-1 space-y-8 overflow-y-auto px-6 py-7 sm:px-8">
          {/* Metrics Strip */}
          <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-[14px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
                Score
              </p>
              <p className="mt-1.5 text-[22px] font-bold text-[#142543]">
                {attempt.score}/{attempt.totalQuestions}
              </p>
              <p className="mt-0.5 text-[12px] text-[#64748b]">
                {pendingEssays > 0
                  ? `${pendingEssays} essay${pendingEssays === 1 ? '' : 's'} pending`
                  : `${metrics?.scorePercent ?? 0}%`}
              </p>
            </div>

            <div className="rounded-[14px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
                Total time
              </p>
              <p className="mt-1.5 text-[22px] font-bold text-[#142543]">
                {formatDurationSeconds(metrics?.totalTimeSeconds)}
              </p>
              <p className="mt-0.5 text-[12px] text-[#64748b]">
                {metrics?.answeredCount ?? 0}/{attempt.totalQuestions} answered
              </p>
            </div>

            <div className="rounded-[14px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
                Avg / item
              </p>
              <p className="mt-1.5 text-[22px] font-bold text-[#142543]">
                {formatAvgSeconds(metrics?.averageFinishTimeSeconds)}
              </p>
              <p className="mt-0.5 text-[12px] text-[#64748b]">
                {metrics?.expectedAvgSeconds
                  ? `Exp ~${formatAvgSeconds(metrics.expectedAvgSeconds)}`
                  : 'Recorded'}
              </p>
            </div>

            <div className="rounded-[14px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
                Focus signals
              </p>
              <p
                className={`mt-1.5 text-[22px] font-bold ${
                  tabSwitches > 0 || fullscreenExits > 0 ? 'text-[#b45309]' : 'text-[#142543]'
                }`}
              >
                {tabSwitches + fullscreenExits}
              </p>
              <p className="mt-0.5 text-[12px] text-[#64748b]">
                {tabSwitches} tab · {fullscreenExits} exit{fullscreenExits === 1 ? '' : 's'}
              </p>
            </div>
          </section>

          {/* Side-by-Side: Per-student Reopen + Double-Click Delete Student Data */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Reopen Section */}
            <div className="flex flex-col justify-between gap-3 rounded-[14px] border border-[#e2e8f0] bg-white p-5">
              <div>
                <p className="text-[13px] font-semibold text-[#142543]">Retake access</p>
                <p className="mt-1 text-[12px] leading-[1.45] text-[#64748b]">
                  {examAllowRetake
                    ? 'Open for all students. Unfinished progress stays saved.'
                    : attempt.reopenAllowed
                      ? 'Reopened for this student. Unfinished progress stays saved.'
                      : 'Locked after submission. Reopening preserves unfinished progress.'}
                </p>
              </div>

              <div className="pt-1">
                {examAllowRetake ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eff6ff] px-3 py-1 text-[12px] font-semibold text-[#2563eb]">
                    <RotateCcw className="h-3.5 w-3.5" />
                    Open (All)
                  </span>
                ) : onToggleReopenStudent ? (
                  <button
                    type="button"
                    disabled={isReopenPending}
                    aria-label={
                      attempt.reopenAllowed
                        ? `Lock retake for ${attempt.testTakerName || 'Test Taker'}`
                        : `Reopen exam for ${attempt.testTakerName || 'Test Taker'}`
                    }
                    onClick={() => onToggleReopenStudent(attempt.id, !attempt.reopenAllowed)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border px-3.5 py-2 text-[12px] font-semibold transition disabled:opacity-60 ${
                      attempt.reopenAllowed
                        ? 'border-[#0d9488]/40 bg-[#ecfdf5] text-[#0f766e] hover:bg-[#d1fae5]'
                        : 'border-[#2563eb]/40 bg-white text-[#2563eb] hover:bg-[#eff6ff]'
                    }`}
                  >
                    {attempt.reopenAllowed ? (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        Reopened · Lock
                      </>
                    ) : (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reopen for student
                      </>
                    )}
                  </button>
                ) : null}
              </div>
            </div>

            {/* Delete Past Performance & Data Section (Double-Click Safeguard) */}
            {onDeleteAttempt ? (
              <div className="flex flex-col justify-between gap-3 rounded-[14px] border border-[#dc2626]/25 bg-[#fef2f2]/45 p-5">
                <div>
                  <p className="text-[13px] font-semibold text-[#991b1b]">Delete student data</p>
                  <p className="mt-1 text-[12px] leading-[1.45] text-[#7f1d1d]/80">
                    {armedDelete
                      ? 'Permanent action: click again to wipe score, answers, reflections & saved progress.'
                      : 'Permanently removes this student’s past performance and exam data. Requires two clicks.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isDeletePending}
                    aria-label={
                      armedDelete
                        ? `Confirm permanent delete for ${attempt.testTakerName || 'Test Taker'}`
                        : `Delete data for ${attempt.testTakerName || 'Test Taker'}`
                    }
                    onClick={() => {
                      if (!armedDelete) {
                        setArmedDelete(true);
                        return;
                      }
                      setArmedDelete(false);
                      onDeleteAttempt(attempt.id);
                    }}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-[12px] font-semibold transition disabled:opacity-60 ${
                      armedDelete
                        ? 'bg-[#dc2626] text-white shadow-sm hover:bg-[#b91c1c]'
                        : 'border border-[#dc2626]/40 bg-white text-[#b91c1c] hover:bg-[#fee2e2]'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {isDeletePending
                      ? 'Deleting...'
                      : armedDelete
                        ? 'Click again to delete'
                        : 'Delete data'}
                  </button>

                  {armedDelete ? (
                    <button
                      type="button"
                      disabled={isDeletePending}
                      onClick={() => setArmedDelete(false)}
                      className="cursor-pointer rounded-[10px] border border-[#e2e8f0] bg-white px-3 py-2 text-[12px] font-semibold text-[#475569] transition hover:bg-[#f8fafc]"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </section>

          {/* Concept Reflections (Micro-Defense) */}
          {(attempt.microDefenses || []).length > 0 ? (
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#2563eb]" />
                <h3 className="text-[14px] font-semibold text-[#142543]">
                  Concept Reflections
                </h3>
              </div>

              <div className="space-y-4">
                {attempt.microDefenses.map((md) => {
                  const reflectionBody = md.reflectionText ?? md.testTakerEssay ?? '';
                  const promptBody = md.reflectionPrompt ?? md.essayPrompt ?? '';
                  const words = countWords(reflectionBody);
                  const wpm =
                    md.timeTakenSeconds > 0
                      ? Math.round((words * 60) / md.timeTakenSeconds)
                      : 0;
                  const showFastWarning = md.aiFlaggedImplausible || wpm > 130;

                  return (
                    <div
                      key={md.id}
                      className="space-y-3 rounded-[14px] border border-[#e2e8f0] bg-[#f8fafc]/70 p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#64748b]">
                        <span className="font-semibold text-[#2563eb]">Ungraded check</span>
                        <span>
                          {words} words · {md.timeTakenSeconds || 0}s
                        </span>
                      </div>
                      {promptBody ? (
                        <p className="text-[13px] font-medium text-[#475569]">{promptBody}</p>
                      ) : null}
                      {reflectionBody ? (
                        <blockquote className="rounded-[10px] border border-[#e2e8f0] bg-white p-4 text-[14px] leading-[1.6] text-[#142543]">
                          {reflectionBody}
                        </blockquote>
                      ) : (
                        <p className="text-[13px] italic text-[#94a3b8]">No reflection submitted.</p>
                      )}
                      {showFastWarning && !md.aiAnalysis ? (
                        <p className="text-[12px] font-semibold text-[#b45309]">
                          Unusually fast composition ({wpm} WPM).
                        </p>
                      ) : null}
                      {md.aiAnalysis ? (
                        <p className="text-[13px] leading-[1.55] text-[#475569]">
                          <strong className="text-[#142543]">AI note:</strong> {md.aiAnalysis}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Per-question Responses & Manual Essay Grading */}
          <section className="space-y-4">
            <h3 className="text-[14px] font-semibold text-[#142543]">
              Responses ({(attempt.answers || []).length})
            </h3>

            {(attempt.answers || []).length > 0 ? (
              <div className="space-y-4">
                {attempt.answers.map((ans, idx) => {
                  const qType = ans.questionType || 'MULTIPLE_CHOICE';
                  const typeBadge =
                    ANSWER_TYPE_LABELS[qType] || ANSWER_TYPE_LABELS.MULTIPLE_CHOICE;
                  const isEssay = qType === 'ESSAY';
                  const isIdentification = qType === 'IDENTIFICATION';
                  const essayPending = isEssay && !ans.manuallyGraded;
                  const ansFullscreenExits = Number(ans.fullscreenExits || 0);

                  return (
                    <div
                      key={ans.id || idx}
                      className="space-y-3 rounded-[14px] border border-[#e2e8f0] bg-white p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 text-[14px] leading-[1.5]">
                          <span
                            className={`mr-2 inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${typeBadge.badgeClass}`}
                          >
                            {typeBadge.label}
                          </span>
                          <span className="font-semibold text-[#142543]">
                            Q{ans.questionOrder || idx + 1}.
                          </span>{' '}
                          <span className="text-[#334155]">{ans.questionText}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[12px]">
                          {qType === 'MULTIPLE_CHOICE' ? (
                            <span
                              className={`rounded px-2 py-0.5 font-semibold ${
                                ans.correct
                                  ? 'bg-[#ecfdf5] text-[#0f766e]'
                                  : 'bg-[#f8fafc] text-[#64748b]'
                              }`}
                            >
                              {ans.selectedOption || '—'}{' '}
                              {ans.correct ? '✓' : `(${ans.correctOption})`}
                            </span>
                          ) : isIdentification ? (
                            <span
                              className={`rounded px-2 py-0.5 font-semibold ${
                                ans.correct
                                  ? 'bg-[#ecfdf5] text-[#0f766e]'
                                  : 'bg-[#fef2f2] text-[#dc2626]'
                              }`}
                            >
                              {ans.correct ? 'Matched ✓' : 'No match ✗'}
                            </span>
                          ) : (
                            <span
                              className={`rounded px-2 py-0.5 font-semibold ${
                                essayPending
                                  ? 'bg-[#f5f3ff] text-[#7c3aed]'
                                  : ans.correct
                                    ? 'bg-[#ecfdf5] text-[#0f766e]'
                                    : 'bg-[#fef2f2] text-[#dc2626]'
                              }`}
                            >
                              {essayPending
                                ? 'Pending grade'
                                : ans.correct
                                  ? 'Correct ✓'
                                  : 'Incorrect ✗'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Compact telemetry badges */}
                      <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#64748b]">
                        <span className="inline-flex items-center gap-1 font-medium text-[#142543]">
                          <Clock className="h-3.5 w-3.5 text-[#2563eb]" />
                          {ans.timeSpentSeconds}s
                        </span>
                        {ans.expectedTimeSeconds ? (
                          <span>/ {ans.expectedTimeSeconds}s exp</span>
                        ) : null}
                        {ans.tabSwitches > 0 ? (
                          <span className="rounded bg-[#fffbeb] px-2 py-0.5 font-semibold text-[#b45309]">
                            {ans.tabSwitches} tab
                          </span>
                        ) : null}
                        {ansFullscreenExits > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded bg-[#fffbeb] px-2 py-0.5 font-semibold text-[#b45309]">
                            <Maximize2 className="h-3 w-3" />
                            {ansFullscreenExits} fullscreen exit{ansFullscreenExits === 1 ? '' : 's'}
                          </span>
                        ) : null}
                        {ans.flagged || ans.flagReason ? (
                          <span className="rounded bg-[#fef2f2] px-2 py-0.5 font-semibold text-[#dc2626]">
                            {ans.flagReason || 'Flagged'}
                          </span>
                        ) : null}
                      </div>

                      {isIdentification ? (
                        <div className="space-y-1 rounded-[10px] bg-[#f8fafc] px-4 py-3 text-[13px] text-[#475569]">
                          <p>
                            <strong className="text-[#142543]">Answer:</strong>{' '}
                            {ans.answerText ? (
                              <span>{ans.answerText}</span>
                            ) : (
                              <span className="italic text-[#94a3b8]">Blank</span>
                            )}
                          </p>
                          {Array.isArray(ans.acceptedAnswers) && ans.acceptedAnswers.length > 0 ? (
                            <p className="text-[12px]">
                              <strong className="text-[#142543]">Accepted:</strong>{' '}
                              {ans.acceptedAnswers.join(' · ')}
                            </p>
                          ) : null}
                        </div>
                      ) : null}

                      {isEssay ? (
                        <div className="space-y-3 rounded-[12px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
                          <div className="flex items-center justify-between text-[12px] font-semibold text-[#64748b]">
                            <span>Essay response</span>
                            <span>{countWords(ans.answerText)} words</span>
                          </div>
                          {ans.answerText ? (
                            <p className="whitespace-pre-wrap text-[14px] leading-[1.6] text-[#142543]">
                              {ans.answerText}
                            </p>
                          ) : (
                            <p className="text-[13px] italic text-[#94a3b8]">No response.</p>
                          )}
                          {ans.referenceAnswer ? (
                            <p className="border-t border-[#e2e8f0] pt-2.5 text-[12px] text-[#64748b]">
                              <strong className="text-[#142543]">Rubric:</strong>{' '}
                              {ans.referenceAnswer}
                            </p>
                          ) : null}
                          {onGradeAnswer && ans.id ? (
                            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#e2e8f0] pt-3">
                              <button
                                type="button"
                                disabled={isGradingPending}
                                onClick={() => onGradeAnswer(attempt.id, ans.id, false)}
                                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-[12px] font-semibold transition disabled:opacity-60 ${
                                  ans.manuallyGraded && !ans.correct
                                    ? 'border-[#dc2626] bg-[#fef2f2] text-[#dc2626]'
                                    : 'border-[#e2e8f0] bg-white text-[#64748b] hover:border-[#dc2626]/50 hover:text-[#dc2626]'
                                }`}
                              >
                                <X className="h-3.5 w-3.5" />
                                Mark incorrect
                              </button>
                              <button
                                type="button"
                                disabled={isGradingPending}
                                onClick={() => onGradeAnswer(attempt.id, ans.id, true)}
                                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-[12px] font-semibold transition disabled:opacity-60 ${
                                  ans.manuallyGraded && ans.correct
                                    ? 'border-[#0d9488] bg-[#ecfdf5] text-[#0f766e]'
                                    : 'border-[#e2e8f0] bg-white text-[#0f766e] hover:border-[#0d9488] hover:bg-[#ecfdf5]'
                                }`}
                              >
                                <Check className="h-3.5 w-3.5" />
                                Mark correct
                              </button>
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[13px] text-[#64748b]">No responses recorded.</p>
            )}
          </section>
        </div>

        {/* Sticky Footer: Proctor Note & Decision Actions */}
        <footer className="space-y-4 border-t border-[#e2e8f0] bg-[#f8fafc]/80 px-6 py-5 sm:px-8">
          <div>
            <label
              htmlFor="triage-drawer-note"
              className="block text-[12px] font-semibold text-[#142543]"
            >
              Internal proctor review note
            </label>
            <textarea
              id="triage-drawer-note"
              rows={2}
              value={reviewNote}
              onChange={(event) => {
                setReviewNote(event.target.value);
                if (noteError) onClearError?.();
              }}
              placeholder="Optional note (private to proctors)..."
              className="mt-1.5 w-full rounded-[12px] border border-[#e2e8f0] bg-white px-3.5 py-2.5 text-[14px] text-[#142543] outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#eff6ff]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              disabled={isPending}
              onClick={() => onDecision(false, reviewNote)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] border border-[#ef4444]/60 bg-[#fef2f2] px-4 py-2.5 text-[14px] font-semibold text-[#b91c1c] transition hover:bg-[#fee2e2] disabled:opacity-60"
            >
              <Flag className="h-4 w-4" />
              Flag as abnormal
            </button>

            <button
              type="button"
              disabled={isPending}
              onClick={() => onDecision(true, reviewNote)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] bg-[#0d9488] px-5 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#0f766e] disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              Approve &amp; verify
            </button>
          </div>
        </footer>
      </aside>
    </div>
  );
}
