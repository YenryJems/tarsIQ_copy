import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Lock,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import EmptyState from '@/components/ui/EmptyState';
import ErrorState from '@/components/ui/ErrorState';
import LoadingState from '@/components/ui/LoadingState';
import StatusBadge from '@/components/ui/StatusBadge';
import { ToastNotice } from '@/components/ui/ToastNotification';
import { quizApi } from '@/features/quizzes/api/quizApi';
import { toApiError } from '@/lib/httpClient';
import { attemptApi } from '../api/attemptApi';
import {
  computeAttemptMetrics,
  formatAvgSeconds,
  formatDurationSeconds,
} from '../utils/attemptMetrics';
import AttemptReviewDrawer from './AttemptReviewDrawer';

const TRIAGE_FILTERS = [
  { id: 'ALL', label: 'All' },
  { id: 'NEEDS_WATCHING', label: 'Flagged' },
  { id: 'VERIFIED', label: 'Verified' },
];

const SORT_OPTIONS = [
  { id: 'FLAGGED_FIRST', label: 'Flagged first' },
  { id: 'FASTEST_AVG', label: 'Fastest pace' },
  { id: 'SCORE_DESC', label: 'Highest score' },
  { id: 'RECENT', label: 'Most recent' },
];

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

function toDateTimeLocalValue(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export default function ProctorTriageTab({
  room,
  quizzes = [],
  attempts: initialAttemptsProp,
  initialAttempts,
  attemptsLoading = false,
  attemptsError = null,
  onRetryAttempts,
  searchQuery = '',
}) {
  const queryClient = useQueryClient();
  const [selectedQuizId, setSelectedQuizId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('FLAGGED_FIRST');
  const [drawerAttemptId, setDrawerAttemptId] = useState(null);
  const [noteError, setNoteError] = useState(null);
  const [actionNotice, setActionNotice] = useState(null);
  const [reopenNotice, setReopenNotice] = useState(null);
  const [reopenError, setReopenError] = useState(null);
  const [localOverrides, setLocalOverrides] = useState({});
  const [deletedAttemptIds, setDeletedAttemptIds] = useState([]);
  const [quizOverrides, setQuizOverrides] = useState({});
  const [deadlineDraft, setDeadlineDraft] = useState('');

  const seededAttempts = initialAttemptsProp ?? initialAttempts;

  const {
    data: fetchedAttempts = [],
    isLoading: queryLoading,
    isError: queryIsError,
    error: queryError,
    refetch,
  } = useQuery({
    queryKey: ['room-attempts', String(room?.id)],
    queryFn: () => attemptApi.getRoomAttempts(room.id),
    enabled: Boolean(room?.id) && seededAttempts === undefined,
    initialData: seededAttempts,
  });

  const isLoading = seededAttempts === undefined ? queryLoading : attemptsLoading;
  const isError = seededAttempts === undefined ? queryIsError : Boolean(attemptsError);
  const error = seededAttempts === undefined ? queryError : attemptsError;

  const attempts = useMemo(() => {
    const base = seededAttempts !== undefined ? seededAttempts : fetchedAttempts;
    return (base || [])
      .filter((item) => !deletedAttemptIds.includes(Number(item.id)))
      .map((item) => (localOverrides[item.id] ? { ...item, ...localOverrides[item.id] } : item));
  }, [seededAttempts, fetchedAttempts, localOverrides, deletedAttemptIds]);

  const metricsByAttemptId = useMemo(() => {
    const map = new Map();
    attempts.forEach((a) => {
      map.set(a.id, computeAttemptMetrics(a));
    });
    return map;
  }, [attempts]);

  const examSummaries = useMemo(() => {
    const examMap = new Map();

    (quizzes || []).forEach((quiz) => {
      const override = quizOverrides[quiz.id];
      examMap.set(String(quiz.id), {
        id: quiz.id,
        title: quiz.title || `Exam #${quiz.id}`,
        published: Boolean(quiz.published),
        allowRetake:
          override && typeof override.allowRetake === 'boolean'
            ? override.allowRetake
            : Boolean(quiz.allowRetake),
        deadlineAt:
          override && Object.prototype.hasOwnProperty.call(override, 'deadlineAt')
            ? override.deadlineAt
            : quiz.deadlineAt || null,
        difficulty: quiz.difficulty || 'MEDIUM',
        timeLimitMinutes: quiz.timeLimitMinutes ?? 20,
        questionCount: quiz.questionCount ?? 0,
        attempts: [],
      });
    });

    attempts.forEach((attempt) => {
      const key = String(attempt.quizId);
      if (!examMap.has(key)) {
        const override = quizOverrides[attempt.quizId];
        examMap.set(key, {
          id: attempt.quizId,
          title: attempt.quizTitle || `Exam #${attempt.quizId}`,
          published: true,
          allowRetake: Boolean(override?.allowRetake),
          difficulty: 'MEDIUM',
          timeLimitMinutes: null,
          questionCount: attempt.totalQuestions || 0,
          attempts: [],
        });
      }
      examMap.get(key).attempts.push(attempt);
    });

    const normalizedQuery = searchQuery.trim().toLowerCase();

    return Array.from(examMap.values())
      .map((exam) => {
        const count = exam.attempts.length;
        const flaggedCount = exam.attempts.filter((a) => a.triageStatus !== 'VERIFIED').length;
        const reopenedStudentsCount = exam.attempts.filter((a) => Boolean(a.reopenAllowed)).length;
        const pendingEssaysCount = exam.attempts.reduce(
          (sum, a) => sum + Number(a.pendingManualGradeCount || 0),
          0
        );
        const avgScorePercent =
          count > 0
            ? Math.round(
                exam.attempts.reduce(
                  (sum, a) => sum + (metricsByAttemptId.get(a.id)?.scorePercent || 0),
                  0
                ) / count
              )
            : null;
        const avgFinishSeconds =
          count > 0
            ? Math.round(
                (exam.attempts.reduce(
                  (sum, a) => sum + (metricsByAttemptId.get(a.id)?.averageFinishTimeSeconds || 0),
                  0
                ) /
                  count) *
                  10
              ) / 10
            : null;
        const avgTotalSeconds =
          count > 0
            ? Math.round(
                exam.attempts.reduce(
                  (sum, a) => sum + (metricsByAttemptId.get(a.id)?.totalTimeSeconds || 0),
                  0
                ) / count
              )
            : null;

        return {
          ...exam,
          submissionCount: count,
          flaggedCount,
          reopenedStudentsCount,
          pendingEssaysCount,
          avgScorePercent,
          avgFinishSeconds,
          avgTotalSeconds,
        };
      })
      .filter((exam) => {
        if (!normalizedQuery || selectedQuizId !== null) return true;
        return (
          exam.title.toLowerCase().includes(normalizedQuery) ||
          exam.attempts.some(
            (a) =>
              String(a.testTakerName || '').toLowerCase().includes(normalizedQuery) ||
              String(a.testTakerEmail || '').toLowerCase().includes(normalizedQuery)
          )
        );
      });
  }, [quizzes, quizOverrides, attempts, metricsByAttemptId, searchQuery, selectedQuizId]);

  const selectedExam = useMemo(() => {
    if (selectedQuizId === null) return null;
    return examSummaries.find((exam) => String(exam.id) === String(selectedQuizId)) || null;
  }, [examSummaries, selectedQuizId]);

  useEffect(() => {
    setDeadlineDraft(toDateTimeLocalValue(selectedExam?.deadlineAt));
  }, [selectedExam?.id, selectedExam?.deadlineAt]);

  const visibleStudents = useMemo(() => {
    if (!selectedExam) return [];
    const normalizedQuery = searchQuery.trim().toLowerCase();

    const filtered = selectedExam.attempts.filter((attempt) => {
      if (statusFilter !== 'ALL' && attempt.triageStatus !== statusFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        String(attempt.testTakerName || '').toLowerCase().includes(normalizedQuery) ||
        String(attempt.testTakerEmail || '').toLowerCase().includes(normalizedQuery)
      );
    });

    return [...filtered].sort((a, b) => {
      const mA = metricsByAttemptId.get(a.id);
      const mB = metricsByAttemptId.get(b.id);

      if (sortBy === 'FLAGGED_FIRST') {
        const flagDiff =
          (a.triageStatus !== 'VERIFIED' ? 1 : 0) - (b.triageStatus !== 'VERIFIED' ? 1 : 0);
        if (flagDiff !== 0) return -flagDiff;
        return (mB?.signalCount || 0) - (mA?.signalCount || 0);
      }
      if (sortBy === 'FASTEST_AVG') {
        return (mA?.averageFinishTimeSeconds || 0) - (mB?.averageFinishTimeSeconds || 0);
      }
      if (sortBy === 'SCORE_DESC') {
        return (mB?.scorePercent || 0) - (mA?.scorePercent || 0);
      }
      return new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime();
    });
  }, [selectedExam, statusFilter, sortBy, searchQuery, metricsByAttemptId]);

  const drawerAttempt = useMemo(() => {
    if (drawerAttemptId === null) return null;
    return attempts.find((a) => Number(a.id) === Number(drawerAttemptId)) || null;
  }, [attempts, drawerAttemptId]);

  const triageMutation = useMutation({
    mutationFn: ({ attemptId, approved, proctorNote }) =>
      attemptApi.triageAttempt(attemptId, { approved, proctorNote }),
    onSuccess: (updated, variables) => {
      const nextStatus =
        updated?.triageStatus || (variables.approved ? 'VERIFIED' : 'NEEDS_WATCHING');
      const nextApproved =
        typeof updated?.proctorApproved === 'boolean'
          ? updated.proctorApproved
          : Boolean(variables.approved);
      const merged = {
        ...(updated || {}),
        triageStatus: nextStatus,
        proctorApproved: nextApproved,
        proctorNote: variables.proctorNote,
      };

      setLocalOverrides((prev) => ({
        ...prev,
        [variables.attemptId]: merged,
      }));

      queryClient.setQueryData(['room-attempts', String(room?.id)], (old) =>
        Array.isArray(old)
          ? old.map((item) =>
              Number(item.id) === Number(variables.attemptId) ? { ...item, ...merged } : item
            )
          : old
      );
      queryClient.invalidateQueries({ queryKey: ['room-attempts', String(room?.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-attempts', room?.id] });
      queryClient.invalidateQueries({ queryKey: ['room-attempts-insights'] });

      setActionNotice(
        variables.approved ? 'Attempt marked Verified.' : 'Attempt flagged as abnormal.'
      );
    },
    onError: (err) => {
      setNoteError(toApiError(err).message);
    },
  });

  const reopenAllMutation = useMutation({
    mutationFn: ({ quizId, allowRetake }) => quizApi.updateQuizAccess(quizId, { allowRetake }),
    onSuccess: (updated, variables) => {
      const nextAllow =
        typeof updated?.allowRetake === 'boolean'
          ? updated.allowRetake
          : Boolean(variables.allowRetake);
      setQuizOverrides((prev) => ({
        ...prev,
        [variables.quizId]: { ...(prev[variables.quizId] || {}), allowRetake: nextAllow },
      }));
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', String(room?.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', room?.id] });
      queryClient.invalidateQueries({ queryKey: ['quiz-detail'] });
      queryClient.invalidateQueries({ queryKey: ['room-attempts-insights'] });
      setReopenError(null);
      setReopenNotice(
        nextAllow
          ? 'Reopened for all students (unfinished progress stays saved).'
          : 'Locked for all students.'
      );
    },
    onError: (err) => {
      setReopenNotice(null);
      setReopenError(toApiError(err).message);
    },
  });

  const deadlineMutation = useMutation({
    mutationFn: ({ quizId, deadlineAt, clearDeadline }) =>
      quizApi.updateQuizAccess(quizId, { deadlineAt, clearDeadline }),
    onSuccess: (updated, variables) => {
      const nextDeadline = variables.clearDeadline
        ? null
        : updated?.deadlineAt || variables.deadlineAt || null;
      setQuizOverrides((prev) => ({
        ...prev,
        [variables.quizId]: { ...(prev[variables.quizId] || {}), deadlineAt: nextDeadline },
      }));
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', String(room?.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', room?.id] });
      queryClient.invalidateQueries({ queryKey: ['quiz-detail'] });
      queryClient.invalidateQueries({ queryKey: ['room-attempts-insights'] });
      setReopenError(null);
      setReopenNotice(
        nextDeadline
          ? `Exam deadline set to ${formatSubmittedAt(nextDeadline)}.`
          : 'Exam deadline cleared.'
      );
    },
    onError: (err) => {
      setReopenNotice(null);
      setReopenError(toApiError(err).message);
    },
  });

  const deleteAttemptMutation = useMutation({
    mutationFn: ({ attemptId }) => attemptApi.deleteAttempt(attemptId),
    onSuccess: (_, variables) => {
      const removedId = Number(variables.attemptId);
      setDeletedAttemptIds((prev) => (prev.includes(removedId) ? prev : [...prev, removedId]));
      setDrawerAttemptId(null);
      queryClient.setQueryData(['room-attempts', String(room?.id)], (old) =>
        Array.isArray(old) ? old.filter((item) => Number(item.id) !== removedId) : old
      );
      queryClient.invalidateQueries({ queryKey: ['room-attempts', String(room?.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-attempts', room?.id] });
      queryClient.invalidateQueries({ queryKey: ['room-attempts-insights'] });
      setReopenError(null);
      setNoteError(null);
      setReopenNotice(
        `Deleted ${variables.studentName || 'student'}’s past performance and exam data.`
      );
    },
    onError: (err) => {
      const msg = toApiError(err).message;
      setNoteError(msg);
      setReopenError(msg);
    },
  });

  const reopenStudentMutation = useMutation({
    mutationFn: ({ attemptId, reopened }) => attemptApi.reopenAttempt(attemptId, { reopened }),
    onSuccess: (updated, variables) => {
      const nextReopened =
        typeof updated?.reopenAllowed === 'boolean'
          ? updated.reopenAllowed
          : Boolean(variables.reopened);
      const merged = {
        ...(updated || {}),
        reopenAllowed: nextReopened,
      };
      setLocalOverrides((prev) => ({
        ...prev,
        [variables.attemptId]: { ...(prev[variables.attemptId] || {}), ...merged },
      }));
      queryClient.setQueryData(['room-attempts', String(room?.id)], (old) =>
        Array.isArray(old)
          ? old.map((item) =>
              Number(item.id) === Number(variables.attemptId) ? { ...item, ...merged } : item
            )
          : old
      );
      queryClient.invalidateQueries({ queryKey: ['room-attempts', String(room?.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-attempts', room?.id] });
      queryClient.invalidateQueries({ queryKey: ['room-attempts-insights'] });
      setReopenError(null);
      const studentLabel = updated?.testTakerName || variables.studentName || 'student';
      const msg = nextReopened
        ? `Reopened for ${studentLabel}.`
        : `Locked retake for ${studentLabel}.`;
      setReopenNotice(msg);
      if (drawerAttempt && Number(drawerAttempt.id) === Number(variables.attemptId)) {
        setActionNotice(msg);
      }
    },
    onError: (err) => {
      const msg = toApiError(err).message;
      setReopenError(msg);
      setNoteError(msg);
    },
  });

  const gradeAnswerMutation = useMutation({
    mutationFn: ({ attemptId, answerId, correct }) =>
      attemptApi.gradeAttemptAnswer(attemptId, answerId, { correct }),
    onSuccess: (updated, variables) => {
      if (updated) {
        setLocalOverrides((prev) => ({
          ...prev,
          [variables.attemptId]: { ...(prev[variables.attemptId] || {}), ...updated },
        }));
        queryClient.setQueryData(['room-attempts', String(room?.id)], (old) =>
          Array.isArray(old)
            ? old.map((item) =>
                Number(item.id) === Number(variables.attemptId) ? { ...item, ...updated } : item
              )
            : old
        );
      }
      queryClient.invalidateQueries({ queryKey: ['room-attempts', String(room?.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-attempts', room?.id] });
      queryClient.invalidateQueries({ queryKey: ['room-attempts-insights'] });
      setNoteError(null);
      setActionNotice(
        variables.correct ? 'Essay marked correct.' : 'Essay marked incorrect.'
      );
    },
    onError: (err) => {
      setNoteError(toApiError(err).message);
    },
  });

  const handleTriageDecision = (approved, noteText) => {
    if (!drawerAttempt) return;
    setActionNotice(null);
    if (String(noteText || '').length > 1000) {
      setNoteError('Review note must be at most 1000 characters.');
      return;
    }
    setNoteError(null);
    triageMutation.mutate({
      attemptId: drawerAttempt.id,
      approved,
      proctorNote: String(noteText || '').trim() || null,
    });
  };

  if (isLoading) {
    return <LoadingState message="Loading attempts..." variant="page" />;
  }

  if (isError) {
    return (
      <ErrorState
        title="Could not load attempts"
        message={toApiError(error).message}
        actionLabel="Try again"
        onAction={onRetryAttempts || refetch}
      />
    );
  }

  const totalFlaggedRoomWide = attempts.filter((a) => a.triageStatus !== 'VERIFIED').length;

  return (
    <div className="space-y-6">
      <ToastNotice message={reopenNotice} type="success" triggerKey={reopenNotice} />
      <ToastNotice message={reopenError} type="error" triggerKey={reopenError} />
      {/* Minimal Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <h1 className="text-[28px] leading-[1.2] font-bold tracking-tight text-[#142543] sm:text-[32px]">
          {selectedExam ? selectedExam.title : 'Results & review'}
        </h1>

        {selectedExam ? (
          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            <button
              type="button"
              disabled={reopenAllMutation.isPending}
              onClick={() =>
                reopenAllMutation.mutate({
                  quizId: selectedExam.id,
                  allowRetake: !selectedExam.allowRetake,
                })
              }
              className={`inline-flex cursor-pointer items-center gap-2 rounded-[12px] border px-4 py-2 text-[13px] font-semibold transition disabled:opacity-60 ${
                selectedExam.allowRetake
                  ? 'border-[#0d9488] bg-[#ecfdf5] text-[#0f766e] hover:bg-[#d1fae5]'
                  : 'border-[#2563eb]/40 bg-[#eff6ff] text-[#2563eb] hover:bg-[#dbeafe]'
              }`}
            >
              {selectedExam.allowRetake ? (
                <>
                  <Lock className="h-4 w-4" />
                  Lock for all
                </>
              ) : (
                <>
                  <RotateCcw className="h-4 w-4" />
                  Reopen for all
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedQuizId(null);
                setDrawerAttemptId(null);
                setStatusFilter('ALL');
                setReopenNotice(null);
                setReopenError(null);
              }}
              className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2 text-[13px] font-semibold text-[#142543] transition hover:bg-[#f8fafc]"
            >
              <ArrowLeft className="h-4 w-4" />
              All exams
            </button>
          </div>
        ) : null}
      </div>

      {/* LEVEL 1: Room Exams */}
      {!selectedExam ? (
        examSummaries.length === 0 ? (
          <EmptyState
            title="No exams yet"
            message="Create an exam in Exam Studio to start collecting submissions."
          />
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-3 gap-4">
              <div className="rounded-[14px] border border-[#e2e8f0] bg-white px-5 py-4 shadow-[var(--shadow-soft-card)]">
                <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
                  Exams
                </p>
                <p className="mt-1 text-[24px] font-bold text-[#142543]">{examSummaries.length}</p>
              </div>
              <div className="rounded-[14px] border border-[#e2e8f0] bg-white px-5 py-4 shadow-[var(--shadow-soft-card)]">
                <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
                  Submissions
                </p>
                <p className="mt-1 text-[24px] font-bold text-[#142543]">{attempts.length}</p>
              </div>
              <div className="rounded-[14px] border border-[#e2e8f0] bg-white px-5 py-4 shadow-[var(--shadow-soft-card)]">
                <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
                  Flagged
                </p>
                <p
                  className={`mt-1 text-[24px] font-bold ${
                    totalFlaggedRoomWide > 0 ? 'text-[#b45309]' : 'text-[#0f766e]'
                  }`}
                >
                  {totalFlaggedRoomWide}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {examSummaries.map((exam) => (
                <article
                  key={exam.id}
                  className="flex flex-col justify-between gap-4 rounded-[16px] border border-[#e2e8f0] bg-white p-5 shadow-[var(--shadow-soft-card)] transition hover:border-[#2563eb]/40"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge
                          status={exam.published ? 'Published' : 'Draft'}
                          variant="chip"
                        />
                        {exam.allowRetake ? (
                          <span className="rounded-[8px] bg-[#eff6ff] px-2 py-0.5 text-[11px] font-semibold text-[#2563eb]">
                            Open (All)
                          </span>
                        ) : null}
                        {exam.deadlineAt ? (
                          <span
                            className={`rounded-[8px] px-2 py-0.5 text-[11px] font-semibold ${
                              Date.now() > new Date(exam.deadlineAt).getTime()
                                ? 'bg-[#fef2f2] text-[#dc2626]'
                                : 'bg-[#f8fafc] text-[#475569]'
                            }`}
                          >
                            {Date.now() > new Date(exam.deadlineAt).getTime() ? 'Closed · ' : 'Due '}
                            {formatSubmittedAt(exam.deadlineAt)}
                          </span>
                        ) : null}
                        {exam.pendingEssaysCount > 0 ? (
                          <span className="rounded-[8px] bg-[#f5f3ff] px-2 py-0.5 text-[11px] font-semibold text-[#7c3aed]">
                            {exam.pendingEssaysCount} essay{exam.pendingEssaysCount === 1 ? '' : 's'}
                          </span>
                        ) : null}
                      </div>

                      {exam.flaggedCount > 0 ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fffbeb] px-2.5 py-0.5 text-[12px] font-semibold text-[#b45309] ring-1 ring-[#f59e0b]/40">
                          <span className="h-2 w-2 rounded-full bg-[#f59e0b]" />
                          {exam.flaggedCount} flagged
                        </span>
                      ) : exam.submissionCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#ecfdf5] px-2.5 py-0.5 text-[12px] font-semibold text-[#0f766e]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verified
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-[#eff6ff] text-[#2563eb]">
                        <ClipboardCheck className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="truncate text-[17px] font-semibold text-[#142543]">
                          {exam.title}
                        </h2>
                        <p className="text-[12px] text-[#64748b]">
                          {exam.submissionCount} submission{exam.submissionCount === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-[12px] bg-[#f8fafc] px-3 py-2.5 text-center">
                      <div>
                        <p className="text-[10px] font-semibold text-[#64748b] uppercase">Score</p>
                        <p className="text-[14px] font-bold text-[#142543]">
                          {exam.avgScorePercent !== null ? `${exam.avgScorePercent}%` : '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold text-[#64748b] uppercase">Total</p>
                        <p className="text-[14px] font-bold text-[#142543]">
                          {exam.avgTotalSeconds !== null
                            ? formatDurationSeconds(exam.avgTotalSeconds)
                            : '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold text-[#64748b] uppercase">
                          Avg / Item
                        </p>
                        <p className="text-[14px] font-bold text-[#142543]">
                          {exam.avgFinishSeconds !== null
                            ? formatAvgSeconds(exam.avgFinishSeconds)
                            : '—'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedQuizId(exam.id)}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] bg-[#2563eb] px-4 py-2.5 text-[13px] font-semibold text-white transition hover:bg-[#1e3a8a]"
                  >
                    Open attempts
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </article>
              ))}
            </div>
          </div>
        )
      ) : (
        /* LEVEL 2: Minimalist Clickable Horizontal Attempt Bars */
        <div className="space-y-5">
          {/* Compact Exam Summary Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-[14px] border border-[#e2e8f0] bg-white px-4 py-3.5 shadow-[var(--shadow-soft-card)]">
              <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
                Submissions
              </p>
              <p className="mt-1 text-[20px] font-bold text-[#142543]">
                {selectedExam.submissionCount}
              </p>
            </div>
            <div className="rounded-[14px] border border-[#e2e8f0] bg-white px-4 py-3.5 shadow-[var(--shadow-soft-card)]">
              <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
                Avg score
              </p>
              <p className="mt-1 text-[20px] font-bold text-[#142543]">
                {selectedExam.avgScorePercent !== null ? `${selectedExam.avgScorePercent}%` : '—'}
              </p>
            </div>
            <div className="rounded-[14px] border border-[#e2e8f0] bg-white px-4 py-3.5 shadow-[var(--shadow-soft-card)]">
              <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
                Avg / item
              </p>
              <p className="mt-1 text-[20px] font-bold text-[#142543]">
                {selectedExam.avgFinishSeconds !== null
                  ? formatAvgSeconds(selectedExam.avgFinishSeconds)
                  : '—'}
              </p>
            </div>
            <div className="rounded-[14px] border border-[#e2e8f0] bg-white px-4 py-3.5 shadow-[var(--shadow-soft-card)]">
              <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
                Flagged
              </p>
              <p
                className={`mt-1 text-[20px] font-bold ${
                  selectedExam.flaggedCount > 0 ? 'text-[#b45309]' : 'text-[#0f766e]'
                }`}
              >
                {selectedExam.flaggedCount}
              </p>
            </div>
          </div>

          {/* Inline Deadline Control Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#e2e8f0] bg-white px-4 py-3 shadow-[var(--shadow-soft-card)]">
            <div className="flex items-center gap-2 text-[13px]">
              <CalendarClock className="h-4 w-4 text-[#2563eb]" />
              <label htmlFor="exam-deadline-input" className="font-semibold text-[#142543]">
                Deadline
              </label>
              {selectedExam.deadlineAt ? (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    Date.now() > new Date(selectedExam.deadlineAt).getTime()
                      ? 'bg-[#fef2f2] text-[#dc2626]'
                      : 'bg-[#eff6ff] text-[#2563eb]'
                  }`}
                >
                  {Date.now() > new Date(selectedExam.deadlineAt).getTime()
                    ? 'Closed'
                    : `Due ${formatSubmittedAt(selectedExam.deadlineAt)}`}
                </span>
              ) : (
                <span className="text-[12px] text-[#64748b]">No deadline</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                id="exam-deadline-input"
                type="datetime-local"
                value={deadlineDraft}
                onChange={(event) => setDeadlineDraft(event.target.value)}
                className="rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] px-3 py-1.5 text-[13px] text-[#142543] outline-none focus:border-[#2563eb] focus:bg-white"
              />
              <button
                type="button"
                disabled={deadlineMutation.isPending || !deadlineDraft}
                onClick={() => {
                  const parsed = new Date(deadlineDraft);
                  if (Number.isNaN(parsed.getTime())) return;
                  deadlineMutation.mutate({
                    quizId: selectedExam.id,
                    deadlineAt: parsed.toISOString(),
                    clearDeadline: false,
                  });
                }}
                className="cursor-pointer rounded-[10px] bg-[#2563eb] px-3.5 py-1.5 text-[12px] font-semibold text-white transition hover:bg-[#1e3a8a] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Save deadline
              </button>
              {selectedExam.deadlineAt ? (
                <button
                  type="button"
                  disabled={deadlineMutation.isPending}
                  onClick={() =>
                    deadlineMutation.mutate({
                      quizId: selectedExam.id,
                      deadlineAt: null,
                      clearDeadline: true,
                    })
                  }
                  className="cursor-pointer rounded-[10px] border border-[#e2e8f0] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#64748b] transition hover:bg-[#f8fafc] hover:text-[#142543] disabled:opacity-50"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>

          {/* Filter & Sort Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter attempts">
              {TRIAGE_FILTERS.map((filter) => {
                const isActive = statusFilter === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => setStatusFilter(filter.id)}
                    className={`cursor-pointer rounded-[10px] px-3.5 py-1.5 text-[13px] font-semibold transition ${
                      isActive
                        ? 'bg-[#2563eb] text-white'
                        : 'border border-[#e2e8f0] bg-white text-[#64748b] hover:text-[#142543]'
                    }`}
                  >
                    {filter.label}
                  </button>
                );
              })}
            </div>

            <select
              id="triage-sort"
              aria-label="Sort attempts"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
              className="rounded-[10px] border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-medium text-[#142543] outline-none focus:border-[#2563eb]"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Clean Full-Width Clickable Horizontal Attempt Bars */}
          {selectedExam.submissionCount === 0 ? (
            <EmptyState
              title="No submissions yet"
              message="Student attempts will appear here once submitted."
            />
          ) : visibleStudents.length === 0 ? (
            <EmptyState
              title="No matching attempts"
              message="Adjust your filter or search query."
            />
          ) : (
            <div className="space-y-2.5" role="list" aria-label="Student attempts">
              {visibleStudents.map((attempt) => {
                const metrics =
                  metricsByAttemptId.get(attempt.id) || computeAttemptMetrics(attempt);
                const isVerified = attempt.triageStatus === 'VERIFIED';
                const isSelected = Number(drawerAttemptId) === Number(attempt.id);
                const pendingEssays = Number(attempt.pendingManualGradeCount || 0);

                return (
                  <button
                    key={attempt.id}
                    type="button"
                    role="listitem"
                    aria-label={`Review attempt for ${attempt.testTakerName || 'Test Taker'}`}
                    onClick={() => {
                      setDrawerAttemptId(attempt.id);
                      setNoteError(null);
                      setActionNotice(null);
                    }}
                    className={`group flex w-full cursor-pointer flex-wrap items-center justify-between gap-4 rounded-[14px] border px-5 py-4 text-left transition-all ${
                      isSelected
                        ? 'border-[#2563eb] bg-[#eff6ff]/60 ring-2 ring-[#2563eb]/20'
                        : !isVerified
                          ? 'border-[#f59e0b]/45 bg-[#fffdf7] hover:border-[#f59e0b] hover:shadow-sm'
                          : 'border-[#e2e8f0] bg-white hover:border-[#2563eb]/45 hover:bg-[#f8fafc]/80 hover:shadow-sm'
                    }`}
                  >
                    {/* Left: Student Name & Time */}
                    <div className="min-w-[180px] flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-semibold text-[#142543]">
                          {attempt.testTakerName || 'Test Taker'}
                        </span>
                        {pendingEssays > 0 ? (
                          <span className="rounded-md bg-[#f5f3ff] px-2 py-0.5 text-[11px] font-semibold text-[#7c3aed]">
                            {pendingEssays} essay{pendingEssays === 1 ? '' : 's'}
                          </span>
                        ) : null}
                        {selectedExam.allowRetake ? (
                          <span className="rounded-md bg-[#eff6ff] px-2 py-0.5 text-[11px] font-semibold text-[#2563eb]">
                            Open (All)
                          </span>
                        ) : attempt.reopenAllowed ? (
                          <span className="rounded-md bg-[#ecfdf5] px-2 py-0.5 text-[11px] font-semibold text-[#0f766e]">
                            Reopened
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-[12px] text-[#64748b]">
                        {formatSubmittedAt(attempt.submittedAt)}
                      </p>
                    </div>

                    {/* Center: Essential Score & Timing */}
                    <div className="flex items-center gap-5 text-[13px]">
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-bold text-[#142543]">
                          {attempt.score}/{attempt.totalQuestions}
                        </span>
                        <span className="text-[12px] font-medium text-[#64748b]">
                          {metrics.scorePercent}%
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-[#475569]">
                        <Clock className="h-3.5 w-3.5 text-[#94a3b8]" />
                        <span className="font-medium">
                          {formatDurationSeconds(metrics.totalTimeSeconds)}
                        </span>
                        <span className="text-[#94a3b8]">·</span>
                        <span
                          className={
                            metrics.isFastPace
                              ? 'font-semibold text-[#dc2626]'
                              : 'text-[#64748b]'
                          }
                        >
                          {formatAvgSeconds(metrics.averageFinishTimeSeconds)}/item
                        </span>
                      </div>
                    </div>

                    {/* Right: Single Status Pill + Chevron */}
                    <div className="flex items-center gap-3">
                      {!isVerified ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fffbeb] px-3 py-1 text-[12px] font-semibold text-[#b45309] ring-1 ring-[#f59e0b]/45">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          {metrics.signalCount > 0
                            ? `${metrics.signalCount} flag${metrics.signalCount === 1 ? '' : 's'}`
                            : 'Flagged'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ecfdf5] px-3 py-1 text-[12px] font-semibold text-[#0f766e]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verified
                        </span>
                      )}

                      <ChevronRight className="h-4 w-4 text-[#94a3b8] transition-transform group-hover:translate-x-0.5 group-hover:text-[#2563eb]" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Spacious Right Slide-Over Attempt Review Drawer */}
      <AttemptReviewDrawer
        attempt={drawerAttempt}
        metrics={drawerAttempt ? metricsByAttemptId.get(drawerAttempt.id) : null}
        examAllowRetake={Boolean(selectedExam?.allowRetake)}
        isPending={triageMutation.isPending}
        isReopenPending={reopenStudentMutation.isPending}
        isDeletePending={deleteAttemptMutation.isPending}
        isGradingPending={gradeAnswerMutation.isPending}
        actionNotice={actionNotice}
        noteError={noteError}
        onClose={() => setDrawerAttemptId(null)}
        onClearError={() => setNoteError(null)}
        onDecision={handleTriageDecision}
        onToggleReopenStudent={(attemptId, reopened) =>
          reopenStudentMutation.mutate({
            attemptId,
            reopened,
            studentName: drawerAttempt?.testTakerName,
          })
        }
        onDeleteAttempt={(attemptId) =>
          deleteAttemptMutation.mutate({
            attemptId,
            studentName: drawerAttempt?.testTakerName,
          })
        }
        onGradeAnswer={(attemptId, answerId, correct) =>
          gradeAnswerMutation.mutate({ attemptId, answerId, correct })
        }
      />
    </div>
  );
}
