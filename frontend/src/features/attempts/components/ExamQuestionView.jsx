import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Clock,
  CloudOff,
  Flag,
  Loader2,
  Lock,
  Maximize2,
} from 'lucide-react';
import { BrandWordmark } from '@/components/brand/BrandMark';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { ToastNotice } from '@/components/ui/ToastNotification';

function formatCountdown(totalSeconds) {
  const clamped = Math.max(0, Number(totalSeconds || 0));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatSavedClock(iso) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

function countWords(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

const TYPE_META = {
  MULTIPLE_CHOICE: {
    label: 'Multiple choice',
    badgeClass: 'bg-[#eff6ff] text-[#2563eb]',
  },
  IDENTIFICATION: {
    label: 'Identification',
    badgeClass: 'bg-[#ecfdf5] text-[#0f766e]',
  },
  ESSAY: {
    label: 'Essay',
    badgeClass: 'bg-[#f5f3ff] text-[#7c3aed]',
  },
};

export default function ExamQuestionView({
  quiz,
  questions,
  currentQuestion,
  currentIndex,
  setCurrentIndex,
  selectedOptions = {},
  textAnswers = {},
  markedForReview = {},
  remainingSeconds,
  saveState = 'idle',
  lastSavedAt = null,
  restoredNotice = null,
  onDismissRestoredNotice,
  onSaveNow,
  requiresFullscreen = false,
  hasUnlockedFullscreen = false,
  onEnterFullscreen,
  submittingExam,
  submitError,
  examContainerRef,
  onSelectOption,
  onChangeTextAnswer,
  onToggleMarkReview,
  onSubmitExam,
}) {
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);

  const isQuestionAnswered = (q) => {
    const qType = q?.questionType || 'MULTIPLE_CHOICE';
    if (qType === 'MULTIPLE_CHOICE') {
      return selectedOptions[q.id] !== null && selectedOptions[q.id] !== undefined;
    }
    return Boolean(String(textAnswers[q.id] || '').trim());
  };

  const answeredCount = questions.filter((q) => isQuestionAnswered(q)).length;
  const unansweredCount = Math.max(0, questions.length - answeredCount);
  const currentType = currentQuestion?.questionType || 'MULTIPLE_CHOICE';
  const typeMeta = TYPE_META[currentType] || TYPE_META.MULTIPLE_CHOICE;

  const optionItems =
    currentQuestion && currentType === 'MULTIPLE_CHOICE'
      ? [
          { key: 'A', text: currentQuestion.optionA },
          { key: 'B', text: currentQuestion.optionB },
          { key: 'C', text: currentQuestion.optionC },
          { key: 'D', text: currentQuestion.optionD },
        ]
      : [];

  const currentTextValue = currentQuestion ? textAnswers[currentQuestion.id] || '' : '';

  return (
    <div
      ref={examContainerRef}
      onCopy={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
      onPaste={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
      className="relative min-h-screen select-none bg-[#f8fafc] px-4 py-6 text-[#142543] md:px-8"
    >
      <ToastNotice
        message={restoredNotice}
        type="success"
        triggerKey={restoredNotice}
        onDismiss={onDismissRestoredNotice}
      />
      <ToastNotice
        message={submitError ? `Could not submit exam: ${submitError.message}` : null}
        type="error"
        triggerKey={submitError?.message}
      />
      {/* Exclusive Fullscreen Branded Cover Screen */}
      {requiresFullscreen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Exclusive fullscreen required"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#f8fafc]/98 p-6 backdrop-blur-md"
        >
          <div className="w-full max-w-md space-y-6 rounded-[24px] border border-[#e2e8f0] bg-white p-8 text-center shadow-[var(--shadow-soft-card)]">
            <div className="flex justify-center">
              <BrandWordmark size={52} textClassName="text-[26px]" />
            </div>

            <div className="space-y-2">
              <h2 className="text-[22px] font-bold tracking-tight text-[#142543]">
                {hasUnlockedFullscreen
                  ? 'Return to fullscreen to continue'
                  : 'Exclusive fullscreen required'}
              </h2>
              <p className="text-[14px] leading-[1.6] text-[#64748b]">
                {hasUnlockedFullscreen
                  ? 'This exam must remain in exclusive fullscreen mode while in progress. Your answers have been saved automatically — return to fullscreen to continue.'
                  : 'To keep your assessment focused and distraction-free, questions are only visible in exclusive fullscreen mode. Your progress saves automatically.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onEnterFullscreen?.()}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[#2563eb] px-5 py-3.5 text-[15px] font-semibold text-white shadow-sm transition hover:bg-[#1e3a8a]"
            >
              <Maximize2 className="h-4 w-4" />
              {hasUnlockedFullscreen ? 'Return to fullscreen' : 'Enter fullscreen & continue'}
            </button>
          </div>
        </div>
      ) : null}
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-[16px] border border-[#e2e8f0] bg-white px-6 py-4 shadow-[var(--shadow-soft-card)]">
          <div className="flex items-center gap-3">
            <BrandWordmark size={34} />
            <div className="h-5 w-px bg-[#e2e8f0]" />
            <div>
              <h1 className="text-[16px] font-bold text-[#142543]">{quiz.title}</h1>
              <p className="inline-flex items-center gap-1.5 text-[12px] text-[#64748b]">
                <Lock className="h-3.5 w-3.5 text-[#2563eb]" />
                Locked exam mode · Copy &amp; paste disabled
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onSaveNow?.()}
              aria-label="Exam auto-save status"
              title="Click to save progress now"
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-[12px] font-semibold transition ${
                saveState === 'offline'
                  ? 'border-[#f59e0b]/40 bg-[#fffbeb] text-[#b45309]'
                  : saveState === 'saving'
                    ? 'border-[#2563eb]/30 bg-[#eff6ff] text-[#2563eb]'
                    : 'border-[#0d9488]/30 bg-[#ecfdf5] text-[#0f766e]'
              }`}
            >
              {saveState === 'saving' ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving progress...
                </>
              ) : saveState === 'offline' ? (
                <>
                  <CloudOff className="h-3.5 w-3.5" />
                  Offline — saved locally
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {formatSavedClock(lastSavedAt)
                    ? `Progress saved · ${formatSavedClock(lastSavedAt)}`
                    : 'Auto-save active'}
                </>
              )}
            </button>

            <div
              aria-label="Countdown timer"
              className="inline-flex items-center gap-2 rounded-[12px] bg-[#eff6ff] px-4 py-2 font-mono text-[16px] font-bold text-[#2563eb]"
            >
              <Clock className="h-4 w-4" />
              <span>{formatCountdown(remainingSeconds ?? (quiz.timeLimitMinutes ?? 15) * 60)}</span>
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
          <main className="space-y-6 rounded-[20px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)] sm:p-8">
            {currentQuestion ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-bold text-[#2563eb]">
                      Question {currentIndex + 1} of {questions.length}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${typeMeta.badgeClass}`}
                    >
                      {typeMeta.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#f8fafc] px-2.5 py-1 text-[12px] font-semibold text-[#64748b]">
                      {currentQuestion.difficulty || quiz.difficulty || 'MEDIUM'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleMarkReview(currentQuestion.id)}
                      className={`inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-[12px] font-semibold transition ${
                        markedForReview[currentQuestion.id]
                          ? 'border-[#f59e0b] bg-[#fffbeb] text-[#b45309]'
                          : 'border-[#e2e8f0] bg-white text-[#64748b] hover:bg-[#f8fafc]'
                      }`}
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                      Mark for review
                    </button>
                  </div>
                </div>

                <p className="text-[18px] leading-[1.5] font-semibold text-[#142543]">
                  {currentQuestion.questionText}
                </p>

                {currentType === 'MULTIPLE_CHOICE' ? (
                  <div className="space-y-3">
                    {optionItems.map((opt) => {
                      const isSelected = selectedOptions[currentQuestion.id] === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => onSelectOption(currentQuestion.id, opt.key)}
                          className={`flex w-full items-start gap-3 rounded-[14px] border p-4 text-left text-[15px] transition ${
                            isSelected
                              ? 'border-[#2563eb] bg-[#eff6ff] font-semibold text-[#1e3a8a]'
                              : 'border-[#e2e8f0] bg-white text-[#142543] hover:bg-[#f8fafc]'
                          }`}
                        >
                          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[8px] border border-current text-[13px] font-bold">
                            {opt.key}
                          </span>
                          <span className="pt-0.5">{opt.text}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : currentType === 'IDENTIFICATION' ? (
                  <div className="space-y-2.5">
                    <label
                      htmlFor={`exam-id-answer-${currentQuestion.id}`}
                      className="block text-[13px] font-semibold text-[#142543]"
                    >
                      Your answer
                    </label>
                    <input
                      id={`exam-id-answer-${currentQuestion.id}`}
                      type="text"
                      maxLength={500}
                      autoComplete="off"
                      spellCheck={false}
                      value={currentTextValue}
                      onCopy={(e) => e.preventDefault()}
                      onCut={(e) => e.preventDefault()}
                      onPaste={(e) => e.preventDefault()}
                      onDrop={(e) => e.preventDefault()}
                      onContextMenu={(e) => e.preventDefault()}
                      onChange={(event) =>
                        onChangeTextAnswer?.(currentQuestion.id, event.target.value)
                      }
                      placeholder="Type your exact answer here..."
                      className="w-full select-text rounded-[14px] border border-[#cbd5e1] bg-white px-4 py-3.5 text-[15px] text-[#142543] transition outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#eff6ff]"
                    />
                    <p className="text-[12px] text-[#64748b]">
                      {currentQuestion.caseSensitive
                        ? 'Case-sensitive: exact capitalization is required for this item.'
                        : 'Type your answer directly (copy & paste is disabled).'}
                    </p>
                  </div>
                ) : (
                  /* ESSAY */
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`exam-essay-answer-${currentQuestion.id}`}
                        className="block text-[13px] font-semibold text-[#142543]"
                      >
                        Your essay response
                      </label>
                      <span className="text-[12px] font-medium text-[#64748b]">
                        {countWords(currentTextValue)}{' '}
                        {countWords(currentTextValue) === 1 ? 'word' : 'words'}
                      </span>
                    </div>
                    <textarea
                      id={`exam-essay-answer-${currentQuestion.id}`}
                      rows={7}
                      maxLength={5000}
                      value={currentTextValue}
                      onCopy={(e) => e.preventDefault()}
                      onCut={(e) => e.preventDefault()}
                      onPaste={(e) => e.preventDefault()}
                      onDrop={(e) => e.preventDefault()}
                      onContextMenu={(e) => e.preventDefault()}
                      onChange={(event) =>
                        onChangeTextAnswer?.(currentQuestion.id, event.target.value)
                      }
                      placeholder="Write your essay response clearly in your own words..."
                      className="w-full select-text rounded-[14px] border border-[#cbd5e1] bg-white px-4 py-3.5 text-[15px] leading-[1.6] text-[#142543] transition outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#eff6ff]"
                    />
                    <p className="text-[12px] text-[#64748b]">
                      Essay responses are reviewed and graded by your proctor. Copy &amp; paste is disabled.
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e8f0] pt-5">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => setCurrentIndex((idx) => Math.max(0, idx - 1))}
                    className="inline-flex items-center gap-2 rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#142543] transition hover:bg-[#f8fafc] disabled:opacity-40"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Previous question
                  </button>

                  <button
                    type="button"
                    disabled={currentIndex >= questions.length - 1}
                    onClick={() =>
                      setCurrentIndex((idx) => Math.min(questions.length - 1, idx + 1))
                    }
                    className="inline-flex items-center gap-2 rounded-[12px] bg-[#2563eb] px-5 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#1e3a8a] disabled:opacity-40"
                  >
                    Next question
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </>
            ) : null}
          </main>

          <aside className="space-y-5 rounded-[20px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)]">
            <div>
              <h2 className="text-[16px] font-bold text-[#142543]">Question navigator</h2>
              <p className="mt-0.5 text-[13px] text-[#64748b]">
                {answeredCount} answered of {questions.length}
              </p>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAnswered = isQuestionAnswered(q);
                const isMarked = Boolean(markedForReview[q.id]);
                const label = String(idx + 1).padStart(2, '0');
                return (
                  <button
                    key={q.id || idx}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`relative rounded-[10px] border py-2 text-[13px] font-bold transition ${
                      isCurrent
                        ? 'border-[#2563eb] bg-[#2563eb] text-white'
                        : isMarked
                          ? 'border-[#f59e0b] bg-[#fffbeb] text-[#b45309]'
                          : isAnswered
                            ? 'border-[#0d9488] bg-[#ecfdf5] text-[#0f766e]'
                            : 'border-[#e2e8f0] bg-[#f8fafc] text-[#64748b] hover:text-[#142543]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={submittingExam}
              onClick={() => setShowSubmitConfirm(true)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#0d9488] px-4 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#0f766e] disabled:opacity-60"
            >
              <Flag className="h-4 w-4" />
              Submit exam
            </button>
          </aside>
        </div>
      </div>

      <ConfirmDialog
        open={showSubmitConfirm}
        title="Submit your exam?"
        message={
          unansweredCount > 0
            ? `You have answered ${answeredCount} of ${questions.length} questions (${unansweredCount} unanswered). Once submitted, you cannot change your answers.`
            : `You have answered all ${questions.length} questions. Once submitted, you cannot change your answers.`
        }
        confirmLabel={submittingExam ? 'Submitting...' : 'Confirm & submit'}
        cancelLabel="Keep reviewing"
        loading={submittingExam}
        onCancel={() => setShowSubmitConfirm(false)}
        onConfirm={() => {
          setShowSubmitConfirm(false);
          onSubmitExam?.();
        }}
      />
    </div>
  );
}
