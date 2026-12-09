import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Lock } from 'lucide-react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { toApiError } from '@/lib/httpClient';
import { BrandWordmark } from '@/components/brand/BrandMark';
import ErrorState from '@/components/ui/ErrorState';
import LoadingState from '@/components/ui/LoadingState';
import { attemptApi } from '../api/attemptApi';
import AttemptResultView from '../components/AttemptResultView';
import ExamQuestionView from '../components/ExamQuestionView';
import MicroDefenseView from '../components/MicroDefenseView';
import { useTimedAssessment } from '../hooks/useTimedAssessment';

const UNGROUNDED_CONSENT_PREFIX = 'tarsiq.ungrounded-consent.';

function hasUngroundedConsent(quizId, locationState) {
  if (locationState?.ungroundedConsented) return true;
  if (typeof window === 'undefined' || !quizId) return false;
  try {
    return window.localStorage.getItem(`${UNGROUNDED_CONSENT_PREFIX}${quizId}`) === 'accepted';
  } catch {
    return false;
  }
}

export default function TimedAssessmentPage() {
  const { roomId, quizId } = useParams();
  const location = useLocation();
  const assessment = useTimedAssessment({ roomId, quizId });

  const resolvedRoomId = roomId || assessment.quiz?.roomId;
  const { data: roomAttempts = [] } = useQuery({
    queryKey: ['room-attempts', String(resolvedRoomId)],
    queryFn: () => attemptApi.getRoomAttempts(resolvedRoomId),
    enabled: Boolean(resolvedRoomId && assessment.quiz && assessment.phase === 'exam'),
    retry: false,
  });

  if (assessment.isLoading) {
    return (
      <div className="min-h-screen bg-[#f8fafc] p-6 md:p-12">
        <div className="mx-auto max-w-4xl">
          <LoadingState message="Preparing locked assessment..." variant="page" />
        </div>
      </div>
    );
  }

  if (assessment.isError || !assessment.quiz) {
    return (
      <div className="min-h-screen bg-[#f8fafc] p-6 md:p-12">
        <div className="mx-auto max-w-3xl space-y-6">
          <BrandWordmark size={38} />
          <div role="alert">
            <ErrorState
              title="Could not load assessment"
              message={toApiError(assessment.error).message}
              actionLabel="Try again"
              onAction={assessment.refetch}
            />
          </div>
          <Link
            to={assessment.roomReturnPath}
            className="inline-flex items-center gap-2 rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#142543]"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to room
          </Link>
        </div>
      </div>
    );
  }

  if (assessment.phase === 'micro-defense' && assessment.submittedAttempt) {
    return (
      <MicroDefenseView
        submittedAttempt={assessment.submittedAttempt}
        currentDefenseIndex={assessment.currentDefenseIndex}
        reflectionText={assessment.reflectionText}
        defenseError={assessment.defenseError}
        submittingDefense={assessment.submittingDefense}
        onReflectionChange={assessment.handleReflectionChange}
        onSubmit={assessment.handleSubmitMicroDefense}
      />
    );
  }

  if (assessment.phase === 'result' && assessment.submittedAttempt) {
    return (
      <AttemptResultView
        quiz={assessment.quiz}
        submittedAttempt={assessment.submittedAttempt}
        roomReturnPath={assessment.roomReturnPath}
      />
    );
  }

  const priorQuizAttempts = (Array.isArray(roomAttempts) ? roomAttempts : []).filter(
    (attempt) => String(attempt.quizId) === String(assessment.quiz.id)
  );
  const isAlreadyCompletedLocked =
    !assessment.quiz.allowRetake &&
    priorQuizAttempts.length > 0 &&
    !priorQuizAttempts.some((attempt) => Boolean(attempt.reopenAllowed));

  if (isAlreadyCompletedLocked) {
    return (
      <div className="min-h-screen bg-[#f8fafc] p-6 md:p-12">
        <div className="mx-auto max-w-xl space-y-6 rounded-[20px] border border-[#e2e8f0] bg-white p-8 shadow-[var(--shadow-soft-card)]">
          <BrandWordmark size={38} />
          <div
            role="alert"
            className="flex items-start gap-3 rounded-[14px] border border-[#dc2626]/35 bg-[#fef2f2] p-5 text-[#991b1b]"
          >
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#dc2626]" />
            <div>
              <h1 className="text-[18px] font-bold text-[#7f1d1d]">
                Exam already completed
              </h1>
              <p className="mt-1 text-[13px] leading-[1.5]">
                You have already submitted <strong>{assessment.quiz.title}</strong>. Ask your
                proctor to reopen it if a retake is needed.
              </p>
            </div>
          </div>
          <Link
            to={assessment.roomReturnPath}
            className="inline-flex items-center gap-2 rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#142543] transition hover:bg-[#f8fafc]"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to room
          </Link>
        </div>
      </div>
    );
  }

  if (
    assessment.quiz.groundingMode === 'UNGROUNDED' &&
    !hasUngroundedConsent(assessment.quiz.id, location.state)
  ) {
    const consentPath = resolvedRoomId
      ? `/rooms/${resolvedRoomId}/exams/${assessment.quiz.id}/consent`
      : `/exams/${assessment.quiz.id}/consent`;
    return <Navigate to={consentPath} replace />;
  }

  const deadlineDate = assessment.quiz?.deadlineAt ? new Date(assessment.quiz.deadlineAt) : null;
  const isDeadlinePassed = Boolean(
    deadlineDate && !Number.isNaN(deadlineDate.getTime()) && Date.now() > deadlineDate.getTime()
  );

  if (isDeadlinePassed) {
    const formattedDeadline = deadlineDate.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
    return (
      <div className="min-h-screen bg-[#f8fafc] p-6 md:p-12">
        <div className="mx-auto max-w-xl space-y-6 rounded-[20px] border border-[#e2e8f0] bg-white p-8 shadow-[var(--shadow-soft-card)]">
          <BrandWordmark size={38} />
          <div
            role="alert"
            className="flex items-start gap-3 rounded-[14px] border border-[#dc2626]/35 bg-[#fef2f2] p-5 text-[#991b1b]"
          >
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#dc2626]" />
            <div>
              <h1 className="text-[18px] font-bold text-[#7f1d1d]">
                Exam closed — deadline passed
              </h1>
              <p className="mt-1 text-[13px] leading-[1.5]">
                <strong>{assessment.quiz.title}</strong> closed on{' '}
                <strong>{formattedDeadline}</strong> and can no longer be taken.
              </p>
            </div>
          </div>
          <Link
            to={assessment.roomReturnPath}
            className="inline-flex items-center gap-2 rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#142543] transition hover:bg-[#f8fafc]"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to room
          </Link>
        </div>
      </div>
    );
  }

  return (
    <ExamQuestionView
      quiz={assessment.quiz}
      questions={assessment.questions}
      currentQuestion={assessment.currentQuestion}
      currentIndex={assessment.currentIndex}
      setCurrentIndex={assessment.setCurrentIndex}
      selectedOptions={assessment.selectedOptions}
      textAnswers={assessment.textAnswers}
      markedForReview={assessment.markedForReview}
      remainingSeconds={assessment.remainingSeconds}
      saveState={assessment.saveState}
      lastSavedAt={assessment.lastSavedAt}
      restoredNotice={assessment.restoredNotice}
      onDismissRestoredNotice={assessment.dismissRestoredNotice}
      onSaveNow={assessment.syncProgressToServer}
      requiresFullscreen={assessment.requiresFullscreen}
      hasUnlockedFullscreen={assessment.hasUnlockedFullscreen}
      onEnterFullscreen={assessment.requestExamFullscreen}
      submittingExam={assessment.submittingExam}
      submitError={assessment.submitError}
      examContainerRef={assessment.examContainerRef}
      onSelectOption={assessment.handleSelectOption}
      onChangeTextAnswer={assessment.handleTextAnswerChange}
      onToggleMarkReview={assessment.handleToggleMarkReview}
      onSubmitExam={assessment.handleSubmitExam}
    />
  );
}
