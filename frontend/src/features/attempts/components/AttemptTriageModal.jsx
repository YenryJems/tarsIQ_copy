import { useEffect, useState } from 'react';
import { Check, CheckCircle2, Clock, Flag, Lock, RotateCcw, ShieldAlert, X } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { ToastNotice } from '@/components/ui/ToastNotification';
import { formatAvgSeconds, formatDurationSeconds } from '../utils/attemptMetrics';

function countWords(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

const ANSWER_TYPE_LABELS = {
  MULTIPLE_CHOICE: { label: 'MCQ', badgeClass: 'bg-[#eff6ff] text-[#2563eb]' },
  IDENTIFICATION: { label: 'Identification', badgeClass: 'bg-[#ecfdf5] text-[#0f766e]' },
  ESSAY: { label: 'Essay', badgeClass: 'bg-[#f5f3ff] text-[#7c3aed]' },
};

export default function AttemptTriageModal({
  attempt,
  metrics,
  examAllowRetake = false,
  isPending = false,
  isReopenPending = false,
  isGradingPending = false,
  actionNotice = null,
  noteError = null,
  onClose,
  onClearError,
  onDecision,
  onToggleReopenStudent,
  onGradeAnswer,
}) {
  const [reviewNote, setReviewNote] = useState(attempt?.proctorNote || '');

  useEffect(() => {
    setReviewNote(attempt?.proctorNote || '');
  }, [attempt?.id, attempt?.proctorNote]);

  if (!attempt) return null;

  const isVerified = attempt.triageStatus === 'VERIFIED';
  const pendingEssays = Number(attempt.pendingManualGradeCount || 0);

  return (
    <Modal
      open={Boolean(attempt)}
      onClose={onClose}
      maxWidth="max-w-3xl"
      title={`${attempt.testTakerName || 'Test Taker'} · ${attempt.quizTitle || 'Room Exam'}`}
      description={`${attempt.testTakerEmail || ''} · Attempt #${attempt.id}`}
    >
      <div className="max-h-[75vh] space-y-5 overflow-y-auto pr-1">
        <ToastNotice message={actionNotice} type="success" triggerKey={actionNotice} />
        <ToastNotice message={noteError} type="error" triggerKey={noteError} />
        {/* Status & Per-student reopen bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#e2e8f0] bg-[#f8fafc] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#64748b]">
            <span>Current triage status:</span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[12px] font-semibold ${
                isVerified
                  ? 'bg-[#ecfdf5] text-[#0f766e]'
                  : 'bg-[#fffbeb] text-[#b45309]'
              }`}
            >
              {isVerified ? 'Verified' : 'Abnormal / Needs watching'}
            </span>
            {metrics?.isFastPace ? (
              <span className="rounded-full bg-[#fef2f2] px-3 py-0.5 text-[12px] font-semibold text-[#dc2626]">
                Abnormally fast pace
              </span>
            ) : null}
          </div>

          {examAllowRetake ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eff6ff] px-3 py-1 text-[12px] font-semibold text-[#2563eb]">
              <RotateCcw className="h-3.5 w-3.5" />
              Reopened for all students
            </span>
          ) : onToggleReopenStudent ? (
            <button
              type="button"
              disabled={isReopenPending}
              onClick={() => onToggleReopenStudent(attempt.id, !attempt.reopenAllowed)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-[12px] font-semibold transition disabled:opacity-60 ${
                attempt.reopenAllowed
                  ? 'border-[#0d9488]/40 bg-[#ecfdf5] text-[#0f766e] hover:bg-[#d1fae5]'
                  : 'border-[#2563eb]/40 bg-white text-[#2563eb] hover:bg-[#eff6ff]'
              }`}
            >
              {attempt.reopenAllowed ? (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  Reopened for student · Lock
                </>
              ) : (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reopen for this student
                </>
              )}
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-3.5">
            <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
              Assessment Score
            </p>
            <p className="mt-1 text-[20px] font-bold text-[#142543]">
              {attempt.score}/{attempt.totalQuestions}
            </p>
            <p className="text-[12px] text-[#64748b]">
              {pendingEssays > 0
                ? `${pendingEssays} essay${pendingEssays === 1 ? '' : 's'} to grade`
                : `${metrics?.scorePercent ?? 0}% accuracy`}
            </p>
          </div>

          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-3.5">
            <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
              Total Time
            </p>
            <p className="mt-1 text-[20px] font-bold text-[#142543]">
              {formatDurationSeconds(metrics?.totalTimeSeconds)}
            </p>
            <p className="text-[12px] text-[#64748b]">
              {metrics?.answeredCount ?? 0}/{attempt.totalQuestions} items submitted
            </p>
          </div>

          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-3.5">
            <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
              Avg Finish / Item
            </p>
            <p className="mt-1 text-[20px] font-bold text-[#142543]">
              {formatAvgSeconds(metrics?.averageFinishTimeSeconds)}
            </p>
            <p className="text-[12px] text-[#64748b]">
              {metrics?.expectedAvgSeconds
                ? `Expected ~${formatAvgSeconds(metrics.expectedAvgSeconds)}`
                : 'Saved on submit'}
            </p>
          </div>

          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-3.5">
            <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
              Tab Switches
            </p>
            <p className="mt-1 text-[20px] font-bold text-[#142543]">
              {attempt.totalTabSwitches || 0}
            </p>
            <p className="text-[12px] text-[#64748b]">
              {metrics?.flaggedAnswerCount || 0} flagged item
              {metrics?.flaggedAnswerCount === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        {/* AI-assisted telemetry, answers & essay grading */}
        <div className="space-y-4 rounded-[16px] border border-[#e2e8f0] bg-[#fffdf9] p-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#f59e0b]" />
            <h3 className="text-[14px] font-semibold text-[#142543]">
              Responses, essay grading &amp; integrity telemetry (proctor-only view)
            </h3>
          </div>

          {(attempt.answers || []).length > 0 ? (
            <div className="space-y-2.5">
              <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
                Per-question responses, timing &amp; focus signals
              </p>
              {attempt.answers.map((ans, idx) => {
                const qType = ans.questionType || 'MULTIPLE_CHOICE';
                const typeBadge = ANSWER_TYPE_LABELS[qType] || ANSWER_TYPE_LABELS.MULTIPLE_CHOICE;
                const isEssay = qType === 'ESSAY';
                const isIdentification = qType === 'IDENTIFICATION';
                const essayPending = isEssay && !ans.manuallyGraded;

                return (
                  <div
                    key={ans.id || idx}
                    className="space-y-2 rounded-[12px] border border-[#e2e8f0] bg-white px-3.5 py-3 text-[13px]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span
                          className={`mr-2 inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${typeBadge.badgeClass}`}
                        >
                          {typeBadge.label}
                        </span>
                        <span className="font-semibold text-[#142543]">
                          Q{ans.questionOrder || idx + 1}:
                        </span>{' '}
                        <span className="text-[#475569]">{ans.questionText}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[12px]">
                        {qType === 'MULTIPLE_CHOICE' ? (
                          <span
                            className={`rounded px-1.5 py-0.5 font-semibold ${
                              ans.correct
                                ? 'bg-[#ecfdf5] text-[#0f766e]'
                                : 'bg-[#f8fafc] text-[#64748b]'
                            }`}
                          >
                            {ans.selectedOption || '—'} {ans.correct ? '✓' : `(${ans.correctOption})`}
                          </span>
                        ) : isIdentification ? (
                          <span
                            className={`rounded px-1.5 py-0.5 font-semibold ${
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
                              ? 'Pending proctor grade'
                              : ans.correct
                                ? 'Graded correct ✓'
                                : 'Graded incorrect ✗'}
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 font-medium text-[#142543]">
                          <Clock className="h-3.5 w-3.5 text-[#2563eb]" />
                          {ans.timeSpentSeconds}s
                        </span>
                        {ans.expectedTimeSeconds ? (
                          <span className="text-[#64748b]">(exp {ans.expectedTimeSeconds}s)</span>
                        ) : null}
                        {ans.tabSwitches > 0 ? (
                          <span className="rounded bg-[#fffbeb] px-2 py-0.5 font-semibold text-[#b45309]">
                            {ans.tabSwitches} tab switch{ans.tabSwitches === 1 ? '' : 'es'}
                          </span>
                        ) : null}
                        {ans.flagged || ans.flagReason ? (
                          <span className="rounded bg-[#fef2f2] px-2 py-0.5 font-semibold text-[#dc2626]">
                            {ans.flagReason || 'Flagged'}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {isIdentification ? (
                      <div className="rounded-[10px] bg-[#f8fafc] px-3 py-2 text-[12px] text-[#475569]">
                        <p>
                          <strong className="text-[#142543]">Student answer:</strong>{' '}
                          {ans.answerText ? (
                            <span>{ans.answerText}</span>
                          ) : (
                            <span className="italic text-[#94a3b8]">No answer submitted</span>
                          )}
                        </p>
                        {Array.isArray(ans.acceptedAnswers) && ans.acceptedAnswers.length > 0 ? (
                          <p className="mt-0.5">
                            <strong className="text-[#142543]">Accepted answers:</strong>{' '}
                            {ans.acceptedAnswers.join(' · ')}
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    {isEssay ? (
                      <div className="space-y-2 rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-3">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748b]">
                          <span>Student essay response</span>
                          <span>{countWords(ans.answerText)} words</span>
                        </div>
                        {ans.answerText ? (
                          <p className="whitespace-pre-wrap text-[13px] leading-[1.55] text-[#142543]">
                            {ans.answerText}
                          </p>
                        ) : (
                          <p className="text-[13px] italic text-[#94a3b8]">
                            No essay response submitted.
                          </p>
                        )}
                        {ans.referenceAnswer ? (
                          <p className="border-t border-[#e2e8f0] pt-2 text-[12px] text-[#64748b]">
                            <strong className="text-[#142543]">Grading rubric:</strong>{' '}
                            {ans.referenceAnswer}
                          </p>
                        ) : null}
                        {onGradeAnswer && ans.id ? (
                          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#e2e8f0] pt-2">
                            <button
                              type="button"
                              disabled={isGradingPending}
                              onClick={() => onGradeAnswer(attempt.id, ans.id, false)}
                              className={`inline-flex cursor-pointer items-center gap-1 rounded-[8px] border px-2.5 py-1 text-[12px] font-semibold transition disabled:opacity-60 ${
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
                              className={`inline-flex cursor-pointer items-center gap-1 rounded-[8px] border px-2.5 py-1 text-[12px] font-semibold transition disabled:opacity-60 ${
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
            <p className="text-[13px] text-[#64748b]">
              No per-question telemetry breakdown recorded for this attempt.
            </p>
          )}

          {(attempt.microDefenses || []).map((md) => {
            const reflectionBody = md.reflectionText ?? md.testTakerEssay ?? '';
            const promptBody = md.reflectionPrompt ?? md.essayPrompt ?? '';
            const words = countWords(reflectionBody);
            const wpm =
              md.timeTakenSeconds > 0 ? Math.round((words * 60) / md.timeTakenSeconds) : 0;
            const showFastWarning = md.aiFlaggedImplausible || wpm > 130;

            return (
              <div
                key={md.id}
                className="space-y-2 rounded-[12px] border border-[#e2e8f0] bg-white p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-bold text-[#2563eb] uppercase">
                    Ungraded Concept Reflection (Micro-Defense)
                  </span>
                  <span className="text-[12px] text-[#64748b]">
                    {words} words · {md.timeTakenSeconds || 0}s
                  </span>
                </div>
                {promptBody ? (
                  <p className="text-[12px] font-medium text-[#64748b]">{promptBody}</p>
                ) : null}
                {reflectionBody ? (
                  <blockquote className="rounded-[10px] bg-[#f8fafc] p-3 text-[13px] text-[#142543]">
                    {reflectionBody}
                  </blockquote>
                ) : (
                  <p className="text-[13px] italic text-[#64748b]">
                    No concept reflection submitted yet.
                  </p>
                )}
                {showFastWarning && !md.aiAnalysis ? (
                  <p className="text-[12px] font-semibold text-[#b45309]">
                    Unusually fast composition pace ({wpm} WPM).
                  </p>
                ) : null}
                {md.aiAnalysis ? (
                  <p className="text-[13px] text-[#64748b]">
                    <strong className="text-[#142543]">AI plausibility note:</strong> {md.aiAnalysis}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Human review note & triage actions */}
        <div className="space-y-4 border-t border-[#e2e8f0] pt-4">
          <div>
            <label
              htmlFor="triage-modal-note"
              className="block text-[13px] font-semibold text-[#142543]"
            >
              Internal proctor review note (optional · never shown to student)
            </label>
            <textarea
              id="triage-modal-note"
              rows={2}
              value={reviewNote}
              onChange={(event) => {
                setReviewNote(event.target.value);
                if (noteError) onClearError?.();
              }}
              placeholder="Document why you approved or flagged this attempt as abnormal (up to 1000 characters)..."
              className="mt-1.5 w-full rounded-[12px] border border-[#e2e8f0] bg-white p-3 text-[14px] text-[#142543] outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#eff6ff]"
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
        </div>
      </div>
    </Modal>
  );
}
