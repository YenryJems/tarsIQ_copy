import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import EmptyState from '@/components/ui/EmptyState';
import ErrorState from '@/components/ui/ErrorState';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import StatusBadge from '@/components/ui/StatusBadge';
import { ToastNotice } from '@/components/ui/ToastNotification';
import { attemptApi } from '@/features/attempts';
import {
  computeAttemptMetrics,
  formatAvgSeconds,
  formatDurationSeconds,
} from '@/features/attempts/utils/attemptMetrics';
import { clearLocalExamProgress } from '@/features/attempts/utils/examProgressStorage';
import { useAuth } from '@/features/auth';
import {
  formatDeadlineLabel,
  isPastDeadline,
} from '@/features/quizzes/utils/deadlineUtils';
import { toApiError } from '@/lib/httpClient';
import MaterialReaderPanel from './MaterialReaderPanel';

export default function TestTakerMaterialsAndExams({
  room,
  mode = 'exams',
  materials = [],
  materialsLoading = false,
  materialsError = null,
  onRetryMaterials,
  quizzes = [],
  quizzesLoading = false,
  quizzesError = null,
  onRetryQuizzes,
  attempts = [],
  searchQuery = '',
  selectedMaterialId = null,
  onSelectMaterial,
  onSelectSection,
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [examTab, setExamTab] = useState('AVAILABLE');
  const [retakeTarget, setRetakeTarget] = useState(null);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Map latest attempt per quizId
  const latestAttemptByQuizId = useMemo(() => {
    const map = new Map();
    (attempts || []).forEach((attempt) => {
      const key = String(attempt.quizId);
      if (!map.has(key)) {
        map.set(key, attempt);
      }
    });
    return map;
  }, [attempts]);

  const quizById = useMemo(() => {
    const map = new Map();
    (quizzes || []).forEach((q) => map.set(String(q.id), q));
    return map;
  }, [quizzes]);

  // Available exams = published quizzes not yet completed by this test taker
  const availableQuizzes = useMemo(() => {
    return (quizzes || []).filter((quiz) => {
      if (latestAttemptByQuizId.has(String(quiz.id))) return false;
      if (!normalizedQuery) return true;
      return (
        String(quiz.title || '').toLowerCase().includes(normalizedQuery) ||
        String(quiz.materialFilename || '').toLowerCase().includes(normalizedQuery) ||
        String(quiz.description || '').toLowerCase().includes(normalizedQuery)
      );
    });
  }, [quizzes, latestAttemptByQuizId, normalizedQuery]);

  // Completed exams = exams where the test taker already has a submitted attempt
  const completedEntries = useMemo(() => {
    return Array.from(latestAttemptByQuizId.values())
      .map((attempt) => ({
        attempt,
        quiz: quizById.get(String(attempt.quizId)) || null,
        metrics: computeAttemptMetrics(attempt),
      }))
      .filter(({ attempt, quiz }) => {
        if (!normalizedQuery) return true;
        return (
          String(attempt.quizTitle || quiz?.title || '')
            .toLowerCase()
            .includes(normalizedQuery) ||
          String(quiz?.materialFilename || '')
            .toLowerCase()
            .includes(normalizedQuery)
        );
      });
  }, [latestAttemptByQuizId, quizById, normalizedQuery]);

  const filteredMaterials = useMemo(() => {
    if (!normalizedQuery) return materials || [];
    return (materials || []).filter((material) =>
      String(material.originalFilename || '').toLowerCase().includes(normalizedQuery)
    );
  }, [materials, normalizedQuery]);

  const deleteAndRetakeMutation = useMutation({
    mutationFn: (attemptId) => attemptApi.deleteAttempt(attemptId),
    onSuccess: (_, __, context) => {
      const targetQuizId = context?.quizId;
      setRetakeTarget(null);
      setConfirmChecked(false);
      setDeleteError(null);
      queryClient.invalidateQueries({ queryKey: ['room-attempts', String(room?.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-attempts', room?.id] });
      if (targetQuizId) {
        clearLocalExamProgress(user?.id, targetQuizId);
        navigate(`/rooms/${room.id}/exams/${targetQuizId}/consent`);
      }
    },
    onError: (err) => {
      setDeleteError(toApiError(err).message);
    },
    onMutate: () => ({ quizId: retakeTarget?.attempt?.quizId }),
  });

  if (mode === 'materials') {
    return (
      <div className="space-y-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-[28px] leading-[1.25] font-bold tracking-tight text-[#142543] sm:text-[32px]">
              Room study materials
            </h1>
            <p className="mt-1 text-[14px] leading-[1.45] text-[#64748b]">
              {room?.title} · Read materials shared by {room?.proctorName}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectSection?.('exams')}
            className="inline-flex items-center gap-2 self-start rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#142543] transition hover:bg-[#f8fafc] sm:self-auto"
          >
            View room exams
          </button>
        </div>

        {materialsLoading ? (
          <LoadingState message="Loading room materials..." variant="cards" />
        ) : materialsError ? (
          <ErrorState
            title="Could not load room materials"
            message={toApiError(materialsError).message}
            actionLabel="Try again"
            onAction={onRetryMaterials}
          />
        ) : filteredMaterials.length === 0 ? (
          <EmptyState
            title={materials.length ? 'No matching materials' : 'No study materials yet'}
            message={
              materials.length
                ? 'Try clearing your room search filter.'
                : 'Your proctor has not shared study materials in this room yet.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredMaterials.map((material) => {
              const isSelected = selectedMaterialId === material.id;
              const isCompleted = material.status === 'COMPLETED';
              return (
                <article
                  key={material.id}
                  className={`flex flex-col justify-between gap-4 rounded-[16px] border p-5 shadow-[var(--shadow-soft-card)] transition ${
                    isSelected
                      ? 'border-[#2563eb] bg-[#eff6ff]/40'
                      : 'border-[#e2e8f0] bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-[#eff6ff] text-[#2563eb]">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="truncate text-[16px] font-semibold text-[#142543]">
                          {material.originalFilename}
                        </h2>
                        <p className="mt-0.5 text-[13px] text-[#64748b]">
                          {Math.max(1, Math.round((material.fileSize || 0) / 1024))} KB ·{' '}
                          {(material.extractedTextLength || 0).toLocaleString()} chars extracted
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={material.status} variant="chip" />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={!isCompleted}
                      onClick={() => onSelectMaterial?.(material.id)}
                      className="inline-flex items-center gap-2 rounded-[12px] bg-[#2563eb] px-4 py-2 text-[14px] font-semibold text-white transition hover:bg-[#1e3a8a] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <BookOpen className="h-4 w-4" />
                      {isSelected ? 'Reading material' : 'Read material'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {selectedMaterialId ? (
          <MaterialReaderPanel
            materialId={selectedMaterialId}
            onClose={() => onSelectMaterial?.(null)}
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <ToastNotice message={deleteError} type="error" triggerKey={deleteError} />
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[28px] leading-[1.25] font-bold tracking-tight text-[#142543] sm:text-[32px]">
            Exams in this room
          </h1>
          <p className="mt-1 text-[14px] leading-[1.45] text-[#64748b]">
            {room?.title} · Test-taker access · Proctor: {room?.proctorName}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => onSelectSection?.('materials')}
            className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#142543] transition hover:bg-[#f8fafc]"
          >
            <BookOpen className="h-4 w-4 text-[#0d9488]" />
            Study materials ({materials.length})
          </button>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#64748b] transition hover:text-[#142543]"
          >
            <ArrowLeft className="h-4 w-4" />
            All rooms
          </Link>
        </div>
      </div>

      {/* Available vs Completed Tabs */}
      <div
        role="tablist"
        aria-label="Exam status tabs"
        className="inline-flex rounded-[14px] border border-[#e2e8f0] bg-white p-1 shadow-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={examTab === 'AVAILABLE'}
          onClick={() => setExamTab('AVAILABLE')}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-[10px] px-4 py-2 text-[14px] font-semibold transition ${
            examTab === 'AVAILABLE'
              ? 'bg-[#2563eb] text-white shadow-xs'
              : 'text-[#64748b] hover:text-[#142543]'
          }`}
        >
          Available exams
          <span
            className={`rounded-full px-2 py-0.5 text-[12px] ${
              examTab === 'AVAILABLE'
                ? 'bg-white/20 text-white'
                : 'bg-[#f8fafc] text-[#64748b]'
            }`}
          >
            {availableQuizzes.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={examTab === 'COMPLETED'}
          onClick={() => setExamTab('COMPLETED')}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-[10px] px-4 py-2 text-[14px] font-semibold transition ${
            examTab === 'COMPLETED'
              ? 'bg-[#0d9488] text-white shadow-xs'
              : 'text-[#64748b] hover:text-[#142543]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          Completed
          <span
            className={`rounded-full px-2 py-0.5 text-[12px] ${
              examTab === 'COMPLETED'
                ? 'bg-white/20 text-white'
                : 'bg-[#f8fafc] text-[#64748b]'
            }`}
          >
            {completedEntries.length}
          </span>
        </button>
      </div>

      {/* AVAILABLE EXAMS TAB */}
      {examTab === 'AVAILABLE' ? (
        quizzesLoading ? (
          <LoadingState message="Loading room exams..." variant="cards" />
        ) : quizzesError ? (
          <ErrorState
            title="Could not load room exams"
            message={toApiError(quizzesError).message}
            actionLabel="Try again"
            onAction={onRetryQuizzes}
          />
        ) : availableQuizzes.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {availableQuizzes.map((quiz) => {
              const deadlineLabel = formatDeadlineLabel(quiz.deadlineAt);
              const expired = isPastDeadline(quiz.deadlineAt);

              return (
                <article
                  key={quiz.id}
                  className="flex flex-col justify-between gap-5 rounded-[16px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)]"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status="Published" variant="chip" />
                      <span className="rounded-[8px] bg-[#f8fafc] px-2.5 py-1 text-[12px] font-semibold text-[#64748b]">
                        {quiz.difficulty || 'MEDIUM'}
                      </span>
                      {quiz.groundingMode === 'UNGROUNDED' ? (
                        <span className="inline-flex items-center gap-1 rounded-[8px] border border-[#f59e0b]/40 bg-[#fffbeb] px-2.5 py-1 text-[12px] font-semibold text-[#b45309]">
                          <AlertTriangle className="h-3 w-3" />
                          Not grounded in room materials
                        </span>
                      ) : null}
                      <span
                        className={`inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 text-[12px] font-semibold ${
                          quiz.allowRetake
                            ? 'bg-[#eff6ff] text-[#2563eb]'
                            : 'bg-[#f8fafc] text-[#64748b]'
                        }`}
                      >
                        {quiz.allowRetake ? (
                          <>
                            <RotateCcw className="h-3 w-3" />
                            Retakes enabled
                          </>
                        ) : (
                          <>
                            <Lock className="h-3 w-3" />
                            Single attempt
                          </>
                        )}
                      </span>
                    </div>

                    <div>
                      <h2 className="text-[20px] leading-[1.35] font-semibold text-[#142543]">
                        {quiz.title}
                      </h2>
                      {quiz.description ? (
                        <p className="mt-1 text-[14px] text-[#64748b]">{quiz.description}</p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] font-medium text-[#64748b]">
                      <span>{quiz.questionCount} questions</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {quiz.timeLimitMinutes ?? 20} min
                      </span>
                      <span>Source: {quiz.materialFilename || 'Manual exam'}</span>
                    </div>

                    {deadlineLabel ? (
                      <div
                        className={`inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[12px] font-semibold ${
                          expired
                            ? 'bg-[#fef2f2] text-[#dc2626]'
                            : 'bg-[#ecfdf5] text-[#0f766e]'
                        }`}
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                        {expired ? `Deadline passed (${deadlineLabel})` : `Due ${deadlineLabel}`}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e8f0] pt-4">
                    <span className="text-[12px] font-medium text-[#64748b]">
                      {expired
                        ? 'Submissions are closed for this exam.'
                        : 'Your timer begins after reviewing rules and consent.'}
                    </span>
                    <button
                      type="button"
                      disabled={expired}
                      onClick={() => navigate(`/rooms/${room.id}/exams/${quiz.id}/consent`)}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] bg-[#2563eb] px-4 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#1e3a8a] disabled:cursor-not-allowed disabled:bg-[#cbd5e1] disabled:text-[#64748b]"
                    >
                      {expired ? 'Deadline passed' : 'Start exam'}
                      {!expired ? <ArrowRight className="h-4 w-4" /> : null}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <EmptyState
            title={
              completedEntries.length > 0 && !normalizedQuery
                ? 'All published exams completed!'
                : quizzes.length
                  ? 'No matching available exams'
                  : 'No published exams yet'
            }
            message={
              completedEntries.length > 0 && !normalizedQuery
                ? 'Check the Completed tab to review your scores or reopenable retakes.'
                : quizzes.length
                  ? 'Try clearing your room search filter.'
                  : 'Your proctor has not published any exams in this room yet.'
            }
            actionLabel={
              completedEntries.length > 0 && !normalizedQuery ? 'View Completed tab' : undefined
            }
            onAction={
              completedEntries.length > 0 && !normalizedQuery
                ? () => setExamTab('COMPLETED')
                : undefined
            }
          />
        )
      ) : (
        /* COMPLETED EXAMS TAB */
        completedEntries.length === 0 ? (
          <EmptyState
            title="No completed exams yet"
            message="Once you submit an exam in this room, it will move here with your score and timing summary."
            actionLabel="View available exams"
            onAction={() => setExamTab('AVAILABLE')}
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {completedEntries.map(({ attempt, quiz, metrics }) => {
              const pendingEssays = Number(attempt.pendingManualGradeCount || 0);
              const isQuizPublished = Boolean(quiz && quiz.published !== false);
              const reopenedForStudent = Boolean(attempt.reopenAllowed);
              const reopenedForAll = Boolean(quiz?.allowRetake);
              const expired = isPastDeadline(quiz?.deadlineAt);
              const canRetake =
                isQuizPublished && (reopenedForAll || reopenedForStudent) && !expired;
              const deadlineLabel = formatDeadlineLabel(quiz?.deadlineAt);

              return (
                <article
                  key={attempt.id}
                  className="flex flex-col justify-between gap-5 rounded-[16px] border border-[#e2e8f0] bg-[#fffdf9] p-6 shadow-[var(--shadow-soft-card)]"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge
                        status="Published"
                        label={pendingEssays > 0 ? 'Pending essay grade' : 'Completed'}
                        variant="chip"
                      />
                      <span className="rounded-[8px] bg-[#eff6ff] px-2.5 py-1 text-[13px] font-bold text-[#2563eb]">
                        {attempt.score}/{attempt.totalQuestions} · {metrics.scorePercent}%
                      </span>
                    </div>

                    <div>
                      <h2 className="text-[19px] font-semibold text-[#142543]">
                        {attempt.quizTitle || quiz?.title || `Exam #${attempt.quizId}`}
                      </h2>
                      <p className="mt-1 text-[13px] text-[#64748b]">
                        Total time: {formatDurationSeconds(metrics.totalTimeSeconds)} · Avg finish:{' '}
                        {formatAvgSeconds(metrics.averageFinishTimeSeconds)} / item (
                        {metrics.answeredCount}/{attempt.totalQuestions} items)
                      </p>
                      {pendingEssays > 0 ? (
                        <p className="mt-1 text-[12px] font-medium text-[#7c3aed]">
                          {pendingEssays} essay item{pendingEssays === 1 ? '' : 's'} awaiting proctor grading.
                        </p>
                      ) : null}
                    </div>

                    {deadlineLabel ? (
                      <p
                        className={`inline-flex items-center gap-1.5 text-[12px] font-semibold ${
                          expired ? 'text-[#dc2626]' : 'text-[#64748b]'
                        }`}
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                        {expired ? `Closed (${deadlineLabel})` : `Deadline: ${deadlineLabel}`}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e8f0] pt-4">
                    {canRetake ? (
                      <>
                        <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#0f766e]">
                          <RotateCcw className="h-3.5 w-3.5" />
                          {reopenedForStudent && !reopenedForAll
                            ? 'Reopened for you by proctor'
                            : 'Reopened by proctor'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setRetakeTarget({ attempt, quiz, metrics });
                            setConfirmChecked(false);
                            setDeleteError(null);
                          }}
                          className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] border border-[#ef4444]/50 bg-[#fef2f2] px-4 py-2 text-[13px] font-semibold text-[#b91c1c] transition hover:bg-[#fee2e2]"
                        >
                          <Trash2 className="h-4 w-4" />
                          Delete attempt &amp; retake
                        </button>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#64748b]">
                        <Lock className="h-3.5 w-3.5" />
                        {expired
                          ? 'Deadline passed · Retakes closed'
                          : 'Taken once · Ask your proctor to reopen if needed'}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}

      {/* Room boundary footer card */}
      <section className="flex flex-col justify-between gap-4 rounded-[16px] border border-[#e2e8f0] bg-white p-5 shadow-[var(--shadow-soft-card)] sm:flex-row sm:items-center">
        <div>
          <h2 className="text-[16px] font-semibold text-[#142543]">Looking for another room?</h2>
          <p className="mt-0.5 text-[13px] text-[#64748b]">
            Create or join rooms from My rooms. This page covers only {room?.title}.
          </p>
        </div>
        <Link
          to="/dashboard"
          className="inline-flex shrink-0 items-center gap-2 rounded-[12px] border border-[#e2e8f0] bg-[#f8fafc] px-4 py-2 text-[13px] font-semibold text-[#142543] transition hover:bg-[#eff6ff] hover:text-[#2563eb]"
        >
          Go to My rooms
        </Link>
      </section>

      {/* Two-Step Precaution Confirmation Modal for Deleting Attempt to Retake */}
      <Modal
        open={Boolean(retakeTarget)}
        onClose={() => {
          if (deleteAndRetakeMutation.isPending) return;
          setRetakeTarget(null);
          setConfirmChecked(false);
          setDeleteError(null);
        }}
        title="Delete previous attempt to retake?"
        description={retakeTarget?.attempt?.quizTitle || retakeTarget?.quiz?.title}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-[12px] border border-[#ef4444]/30 bg-[#fef2f2] p-4 text-[13px] leading-[1.5] text-[#991b1b]">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#dc2626]" />
            <div className="space-y-1">
              <p className="font-semibold text-[#7f1d1d]">
                Precaution: Your previous score will be permanently erased.
              </p>
              <p>
                Deleting attempt #{retakeTarget?.attempt?.id} (Score:{' '}
                <strong>
                  {retakeTarget?.attempt?.score}/{retakeTarget?.attempt?.totalQuestions}
                </strong>
                ) permanently removes your saved score, answers, and submission record so you can
                start a fresh attempt.
              </p>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-[12px] border border-[#e2e8f0] bg-[#f8fafc] p-3.5 text-[13px] font-medium text-[#142543]">
            <input
              type="checkbox"
              checked={confirmChecked}
              onChange={(event) => setConfirmChecked(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#cbd5e1] accent-[#dc2626]"
            />
            <span>
              I understand that my previous attempt and score will be permanently deleted and cannot
              be recovered.
            </span>
          </label>

          <div className="flex flex-wrap justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={deleteAndRetakeMutation.isPending}
              onClick={() => {
                setRetakeTarget(null);
                setConfirmChecked(false);
                setDeleteError(null);
              }}
              className="cursor-pointer rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2 text-[14px] font-semibold text-[#64748b] transition hover:bg-[#f8fafc] hover:text-[#142543] disabled:opacity-60"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={!confirmChecked || deleteAndRetakeMutation.isPending}
              onClick={() => deleteAndRetakeMutation.mutate(retakeTarget.attempt.id)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] bg-[#dc2626] px-4 py-2 text-[14px] font-semibold text-white transition hover:bg-[#b91c1c] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              {deleteAndRetakeMutation.isPending
                ? 'Deleting attempt...'
                : 'Yes, delete & retake exam'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
