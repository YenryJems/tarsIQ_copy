import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, ArrowRight, Clock, Lock, ShieldCheck } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BrandWordmark } from '@/components/brand/BrandMark';
import ErrorState from '@/components/ui/ErrorState';
import LoadingState from '@/components/ui/LoadingState';
import { attemptApi } from '@/features/attempts/api/attemptApi';
import { quizApi } from '@/features/quizzes';
import { toApiError } from '@/lib/httpClient';

const UNGROUNDED_CONSENT_PREFIX = 'tarsiq.ungrounded-consent.';

export default function ExamConsentPage() {
  const { roomId, quizId } = useParams();
  const navigate = useNavigate();
  const [consented, setConsented] = useState(false);
  const [ungroundedAcknowledged, setUngroundedAcknowledged] = useState(false);
  const [openedInNewTab, setOpenedInNewTab] = useState(false);

  const {
    data: quiz,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['quiz-consent', quizId],
    queryFn: () => quizApi.getQuizById(quizId),
    enabled: Boolean(quizId),
    retry: false,
  });

  const resolvedRoomId = roomId || quiz?.roomId;
  const roomReturnPath = resolvedRoomId ? `/rooms/${resolvedRoomId}` : '/dashboard';

  const { data: roomAttempts = [] } = useQuery({
    queryKey: ['room-attempts', String(resolvedRoomId)],
    queryFn: () => attemptApi.getRoomAttempts(resolvedRoomId),
    enabled: Boolean(resolvedRoomId && quiz),
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#fffdf9] p-6 md:p-12">
        <div className="mx-auto max-w-2xl">
          <LoadingState message="Loading exam details..." variant="page" />
        </div>
      </div>
    );
  }

  if (isError || !quiz) {
    const apiErr = toApiError(error);
    return (
      <div className="min-h-screen bg-[#fffdf9] p-6 md:p-12">
        <div className="mx-auto max-w-2xl space-y-6">
          <BrandWordmark size={38} />
          <div role="alert">
            <ErrorState
              title="Could not open exam"
              message={apiErr.message || 'This test is not published yet or you do not have access.'}
              actionLabel="Try again"
              onAction={refetch}
            />
          </div>
          <Link
            to={roomReturnPath}
            className="inline-flex items-center gap-2 rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#142543] transition hover:bg-[#f8fafc]"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to room
          </Link>
        </div>
      </div>
    );
  }

  const questionCount = quiz.questions?.length ?? quiz.questionCount ?? 0;
  const timeLimitMinutes = quiz.timeLimitMinutes ?? 15;
  const formatSummary = (() => {
    const types = new Set((quiz.questions || []).map((q) => q.questionType || 'MULTIPLE_CHOICE'));
    if (types.size === 0) return 'Timed assessment';
    const labels = [];
    if (types.has('MULTIPLE_CHOICE')) labels.push('Multiple-choice');
    if (types.has('IDENTIFICATION')) labels.push('Identification');
    if (types.has('ESSAY')) labels.push('Essay');
    return labels.join(' · ');
  })();

  const isUngrounded = quiz.groundingMode === 'UNGROUNDED';
  const priorQuizAttempts = (Array.isArray(roomAttempts) ? roomAttempts : []).filter(
    (attempt) => String(attempt.quizId) === String(quiz.id)
  );
  const isAlreadyCompletedLocked =
    !quiz.allowRetake &&
    priorQuizAttempts.length > 0 &&
    !priorQuizAttempts.some((attempt) => Boolean(attempt.reopenAllowed));

  const deadlineDate = quiz.deadlineAt ? new Date(quiz.deadlineAt) : null;
  const hasValidDeadline = Boolean(deadlineDate && !Number.isNaN(deadlineDate.getTime()));
  const isDeadlinePassed = Boolean(hasValidDeadline && Date.now() > deadlineDate.getTime());
  const formattedDeadline = hasValidDeadline
    ? deadlineDate.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : null;
  const canStartExam =
    !isDeadlinePassed &&
    !isAlreadyCompletedLocked &&
    consented &&
    (!isUngrounded || ungroundedAcknowledged);

  const takePath = resolvedRoomId
    ? `/rooms/${resolvedRoomId}/exams/${quiz.id}/take`
    : `/exams/${quiz.id}/take`;

  const recordUngroundedConsent = () => {
    if (!isUngrounded || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(`${UNGROUNDED_CONSENT_PREFIX}${quiz.id}`, 'accepted');
    } catch {
      // ignore storage errors
    }
  };

  const handleStartExam = () => {
    if (!canStartExam) return;
    recordUngroundedConsent();
    if (typeof window !== 'undefined' && typeof window.open === 'function') {
      // Do not pass 'noopener' in windowFeatures because browsers always return null
      // even when the tab succeeds, which caused both tabs to load the exam simultaneously.
      const opened = window.open(takePath, '_blank');
      if (opened && !opened.closed) {
        try {
          opened.opener = null;
        } catch {
          // Ignore cross-origin opener restrictions
        }
        setOpenedInNewTab(true);
        return;
      }
    }
    navigate(takePath, { state: { ungroundedConsented: isUngrounded } });
  };

  const handleDecline = () => {
    navigate(roomReturnPath);
  };

  return (
    <div className="min-h-screen bg-[#fffdf9] px-4 py-8 text-[#142543] md:py-12">
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="flex items-center justify-between border-b border-[#e2e8f0] pb-5">
          <BrandWordmark size={38} />
          <span className="rounded-full bg-[#eff6ff] px-3 py-1 text-[12px] font-semibold text-[#2563eb]">
            Timed Assessment Gate
          </span>
        </header>

        <main className="space-y-6 rounded-[20px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)] sm:p-8">
          <div>
            <p className="text-[12px] font-bold tracking-wider text-[#2563eb] uppercase">
              Exam details &amp; consent
            </p>
            <h1 className="mt-1 text-[28px] leading-[1.25] font-bold tracking-tight text-[#142543] sm:text-[32px]">
              Before you begin
            </h1>
            <p className="mt-2 text-[15px] leading-[1.5] text-[#64748b]">
              Review the assessment format and integrity guidelines for{' '}
              <strong className="text-[#142543]">{quiz.title}</strong>.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-[14px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <p className="text-[12px] font-semibold text-[#64748b]">Format</p>
              <p className="mt-1 text-[18px] font-bold text-[#142543]">
                {questionCount} questions
              </p>
              <p className="mt-0.5 text-[12px] text-[#64748b]">{formatSummary}</p>
            </div>
            <div className="rounded-[14px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <p className="text-[12px] font-semibold text-[#64748b]">Time limit</p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-[18px] font-bold text-[#142543]">
                <Clock className="h-4 w-4 text-[#2563eb]" />
                {timeLimitMinutes} minutes
              </p>
              <p className="mt-0.5 text-[12px] text-[#64748b]">Auto-submits at 00:00</p>
            </div>
            <div className="rounded-[14px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <p className="text-[12px] font-semibold text-[#64748b]">Difficulty</p>
              <p className="mt-1 text-[18px] font-bold text-[#142543]">
                {quiz.difficulty || 'MEDIUM'}
              </p>
              <p className="mt-0.5 text-[12px] text-[#64748b]">
                {isUngrounded ? 'Not grounded in room materials' : 'Grounded in room materials'}
              </p>
            </div>
          </div>

          {isAlreadyCompletedLocked ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-[16px] border border-[#dc2626]/40 bg-[#fef2f2] p-5 text-[#991b1b]"
            >
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#dc2626]" />
              <div>
                <h2 className="text-[15px] font-bold text-[#7f1d1d]">
                  Exam already completed
                </h2>
                <p className="mt-1 text-[13px] leading-[1.5]">
                  You have already submitted this single-attempt exam. Ask your proctor to reopen
                  it if a retake is needed.
                </p>
              </div>
            </div>
          ) : null}

          {isDeadlinePassed ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-[16px] border border-[#dc2626]/40 bg-[#fef2f2] p-5 text-[#991b1b]"
            >
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#dc2626]" />
              <div>
                <h2 className="text-[15px] font-bold text-[#7f1d1d]">
                  Exam closed — deadline passed
                </h2>
                <p className="mt-1 text-[13px] leading-[1.5]">
                  This exam closed on <strong>{formattedDeadline}</strong> and can no longer be
                  taken. Contact your proctor if the deadline needs to be extended.
                </p>
              </div>
            </div>
          ) : formattedDeadline ? (
            <div className="flex items-center gap-2 rounded-[12px] border border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 text-[13px] text-[#475569]">
              <Clock className="h-4 w-4 shrink-0 text-[#2563eb]" />
              <span>
                Submission deadline: <strong className="text-[#142543]">{formattedDeadline}</strong>
              </span>
            </div>
          ) : null}

          {isUngrounded ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-[16px] border border-[#f59e0b]/50 bg-[#fffbeb] p-5 text-[#92400e]"
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#d97706]" />
              <div>
                <h2 className="text-[15px] font-bold text-[#78350f]">
                  Heads up: Not grounded in room study materials
                </h2>
                <p className="mt-1 text-[13px] leading-[1.5]">
                  Your proctor marked this exam as <strong>not grounded in room materials</strong>.
                  Questions may cover topics beyond the uploaded files in this room.
                </p>
              </div>
            </div>
          ) : null}

          <div className="space-y-4 rounded-[16px] border border-[#e2e8f0] bg-[#fffdf9] p-5">
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#2563eb]" />
              <div>
                <h2 className="text-[15px] font-semibold text-[#142543]">
                  Locked assessment environment
                </h2>
                <p className="mt-0.5 text-[13px] leading-[1.5] text-[#64748b]">
                  The exam opens in a dedicated fullscreen assessment view. Copy, cut, paste,
                  right-click, and text selection are disabled while in progress, and your answers
                  auto-save continuously.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#0d9488]" />
              <div>
                <h2 className="text-[15px] font-semibold text-[#142543]">
                  Assessment guidelines &amp; reflection check-ins
                </h2>
                <p className="mt-0.5 text-[13px] leading-[1.5] text-[#64748b]">
                  No camera or microphone is used. Standard session timing is recorded during the
                  exam, and you may receive a brief ungraded concept reflection after submitting.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <label
              htmlFor="exam-consent-checkbox"
              className="flex cursor-pointer items-start gap-3 rounded-[14px] border border-[#e2e8f0] bg-[#f8fafc] p-4 text-[14px] font-medium text-[#142543]"
            >
              <input
                id="exam-consent-checkbox"
                type="checkbox"
                checked={consented}
                onChange={(event) => setConsented(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#cbd5e1] text-[#2563eb] focus:ring-[#2563eb]"
              />
              <span>
                I understand the exam rules and consent to timing and focus telemetry for this
                assessment.
              </span>
            </label>

            {isUngrounded ? (
              <label
                htmlFor="exam-ungrounded-checkbox"
                className="flex cursor-pointer items-start gap-3 rounded-[14px] border border-[#f59e0b]/40 bg-[#fffbeb] p-4 text-[14px] font-medium text-[#78350f]"
              >
                <input
                  id="exam-ungrounded-checkbox"
                  type="checkbox"
                  checked={ungroundedAcknowledged}
                  onChange={(event) => setUngroundedAcknowledged(event.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#f59e0b] text-[#d97706] focus:ring-[#f59e0b]"
                />
                <span>
                  I understand this exam is not grounded in the uploaded room study materials.
                </span>
              </label>
            ) : null}
          </div>

          {openedInNewTab ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#0d9488]/30 bg-[#ecfdf5] px-4 py-3.5 text-[13px] font-medium text-[#0f766e]"
            >
              <span>
                Your exam opened in a dedicated browser tab. Switch to that tab to enter fullscreen
                and begin.
              </span>
              <button
                type="button"
                onClick={() => navigate(takePath)}
                className="cursor-pointer font-semibold text-[#142543] underline"
              >
                Open here instead
              </button>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e8f0] pt-5">
            <button
              type="button"
              onClick={handleDecline}
              className="inline-flex items-center gap-2 rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#64748b] transition hover:bg-[#f8fafc] hover:text-[#142543]"
            >
              <ArrowLeft className="h-4 w-4" />
              Decline &amp; return to room
            </button>

            <button
              type="button"
              disabled={!canStartExam}
              onClick={handleStartExam}
              className="inline-flex items-center gap-2 rounded-[12px] bg-[#2563eb] px-5 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#1e3a8a] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Agree &amp; start exam
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}
