import { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Sparkles,
  Star,
  TrendingUp,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AccuracyTrendChart } from '@/components/ui/ChartPanel';
import EmptyState from '@/components/ui/EmptyState';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import {
  buildAccuracyTrendSeries,
  computeAttemptMetrics,
  formatDurationSeconds,
} from '@/features/attempts/utils/attemptMetrics';
import { useAuth } from '@/features/auth';
import {
  formatDeadlineLabel,
  isPastDeadline,
} from '@/features/quizzes/utils/deadlineUtils';

function formatAttemptDate(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function TestTakerRoomOverview({
  room,
  materials = [],
  quizzes = [],
  attempts = [],
  onSelectSection,
  onOpenMaterialReader,
}) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const firstName = user?.firstName?.trim() || user?.name?.split(' ')?.[0] || 'there';

  const accuracyTrendSeries = useMemo(() => buildAccuracyTrendSeries(attempts), [attempts]);

  const completedQuizIds = useMemo(
    () => new Set((attempts || []).map((a) => String(a.quizId))),
    [attempts]
  );

  const pendingQuizzes = useMemo(
    () =>
      (quizzes || []).filter(
        (quiz) => !completedQuizIds.has(String(quiz.id)) && !isPastDeadline(quiz.deadlineAt)
      ),
    [quizzes, completedQuizIds]
  );

  const performanceStats = useMemo(() => {
    const count = (attempts || []).length;
    if (count === 0) {
      return {
        completedCount: 0,
        avgLabel: '—',
        bestLabel: '—',
      };
    }
    const percentages = attempts.map((a) => {
      const total = Number(a.totalQuestions || 0);
      if (total <= 0) return 0;
      return (Number(a.score || 0) / total) * 100;
    });
    const avg = Math.round(percentages.reduce((acc, pct) => acc + pct, 0) / count);
    const best = Math.round(Math.max(...percentages));
    return {
      completedCount: count,
      avgLabel: `${Number.isFinite(avg) ? avg : 0}%`,
      bestLabel: `${Number.isFinite(best) ? best : 0}%`,
    };
  }, [attempts]);

  return (
    <div className="space-y-6">
      {/* Greeting + Quick Actions */}
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-[0.1em] text-[#0f766e] uppercase">
            Test-taker workspace · {room?.title}
          </p>
          <h1 className="mt-1 text-[26px] leading-[1.2] font-bold tracking-tight text-[#142543] sm:text-[28px]">
            Welcome back, {firstName}
          </h1>
          <p className="mt-1 text-[13.5px] leading-[1.45] text-[#64748b]">
            Proctor: {room?.proctorName || 'Room proctor'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onSelectSection('materials')}
            className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-[#e2e8f0] bg-white px-4 py-2 text-[13.5px] font-semibold text-[#142543] transition hover:bg-[#f8fafc]"
          >
            <BookOpen className="h-4 w-4 text-[#0d9488]" aria-hidden="true" />
            Browse materials
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('exams')}
            className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] bg-[#2563eb] px-4 py-2 text-[13.5px] font-semibold text-white transition hover:bg-[#1e3a8a]"
          >
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            View room exams
          </button>
        </div>
      </header>

      {/* 4 Compact KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Available Exams"
          value={pendingQuizzes.length}
          icon={ClipboardCheck}
          tone="blue"
          onClick={() => onSelectSection('exams')}
        />
        <StatCard
          label="Completed Exams"
          value={performanceStats.completedCount}
          icon={CheckCircle2}
          tone="teal"
          onClick={() => onSelectSection('exams')}
        />
        <StatCard
          label="Average Accuracy"
          value={performanceStats.avgLabel}
          icon={TrendingUp}
          tone="teal"
        />
        <StatCard
          label="Best Score"
          value={performanceStats.bestLabel}
          icon={Star}
          tone="teal"
        />
      </div>

      {/* 2-Column Asymmetric Student Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.65fr_1fr]">
        {/* Left Column: Up Next -> Accuracy Chart -> Recent Completed Exams */}
        <div className="space-y-6">
          {/* Up Next — Available Exams */}
          <section className="rounded-[16px] border border-[#e2e8f0] bg-white p-5 shadow-[var(--shadow-soft-card)]">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4">
              <div>
                <h2 className="text-[17px] leading-[1.35] font-semibold text-[#142543]">
                  Up Next — Available Exams
                </h2>
                <p className="mt-0.5 text-[13px] text-[#64748b]">
                  You&apos;re ready. Take your next step when you are.
                </p>
              </div>
              <span className="rounded-[8px] bg-[#eff6ff] px-2.5 py-1 text-[12px] font-semibold text-[#2563eb]">
                {pendingQuizzes.length} available
              </span>
            </div>

            {pendingQuizzes.length > 0 ? (
              <div className="divide-y divide-[#f1f5f9]">
                {pendingQuizzes.map((quiz) => {
                  const deadlineLabel = formatDeadlineLabel(quiz.deadlineAt);
                  const expired = isPastDeadline(quiz.deadlineAt);
                  const isUngrounded = quiz.groundingMode === 'UNGROUNDED';

                  return (
                    <div
                      key={quiz.id}
                      className="flex flex-col justify-between gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <p className="truncate text-[15px] font-semibold text-[#142543]">
                          {quiz.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[12px]">
                          <span className="text-[#64748b]">
                            {quiz.questionCount} items · {quiz.timeLimitMinutes ?? 20} min
                          </span>
                          <StatusBadge
                            variant="chip"
                            status={isUngrounded ? 'Ungrounded' : 'Grounded'}
                          />
                          {deadlineLabel ? (
                            <span
                              className={`inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 font-semibold ${
                                expired
                                  ? 'bg-[#fff1f2] text-[#b91c1c]'
                                  : 'bg-[#fffbeb] text-[#b45309]'
                              }`}
                            >
                              <CalendarClock className="h-3 w-3" aria-hidden="true" />
                              {expired ? `Past deadline (${deadlineLabel})` : `Due ${deadlineLabel}`}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={expired}
                        onClick={() => navigate(`/rooms/${room.id}/exams/${quiz.id}/consent`)}
                        className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-[#2563eb] px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-[#1e3a8a] disabled:cursor-not-allowed disabled:bg-[#e2e8f0] disabled:text-[#64748b]"
                      >
                        <span>{expired ? 'Closed' : 'Start exam'}</span>
                        {!expired ? <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                title={
                  performanceStats.completedCount > 0
                    ? 'All current exams completed!'
                    : 'No published exams yet'
                }
                message={
                  performanceStats.completedCount > 0
                    ? 'You have submitted every published exam in this room. Review your materials or practice below.'
                    : 'Your proctor has not published any exams in this room yet.'
                }
              />
            )}
          </section>

          {/* Accuracy Over Time */}
          <AccuracyTrendChart
            data={accuracyTrendSeries}
            subtitle="A little more confident with every exam."
            badge={
              performanceStats.completedCount > 0
                ? `${performanceStats.avgLabel} average`
                : null
            }
          />

          {/* Recent Completed Exams Table */}
          <section className="rounded-[16px] border border-[#e2e8f0] bg-white p-5 shadow-[var(--shadow-soft-card)]">
            <div className="flex items-center justify-between gap-2 pb-4">
              <h2 className="text-[17px] leading-[1.35] font-semibold text-[#142543]">
                Recent Completed Exams
              </h2>
              <button
                type="button"
                onClick={() => onSelectSection('exams')}
                className="cursor-pointer text-[13px] font-semibold text-[#2563eb] hover:underline"
              >
                View all →
              </button>
            </div>

            {attempts.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13.5px]">
                  <thead>
                    <tr className="border-y border-[#e2e8f0] text-[11px] font-bold tracking-[0.06em] text-[#64748b] uppercase">
                      <th className="py-2.5 pr-4">Exam name</th>
                      <th className="px-3 py-2.5">Submitted</th>
                      <th className="px-3 py-2.5">Score</th>
                      <th className="px-3 py-2.5">Total time</th>
                      <th className="py-2.5 pl-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1f5f9]">
                    {attempts.slice(0, 5).map((attempt) => {
                      const metrics = computeAttemptMetrics(attempt);
                      const pendingEssays = Number(attempt.pendingManualGradeCount || 0);
                      return (
                        <tr key={attempt.id} className="transition hover:bg-[#f8fafc]">
                          <td className="py-3 pr-4 font-semibold text-[#142543]">
                            {attempt.quizTitle || 'Room assessment'}
                          </td>
                          <td className="px-3 py-3 text-[#64748b]">
                            {formatAttemptDate(attempt.submittedAt)}
                          </td>
                          <td className="px-3 py-3 font-semibold text-[#0f766e] tabular-nums">
                            {attempt.score}/{attempt.totalQuestions} · {metrics.scorePercent}%
                          </td>
                          <td className="px-3 py-3 text-[#64748b] tabular-nums">
                            {formatDurationSeconds(metrics.totalTimeSeconds)}
                          </td>
                          <td className="py-3 pl-3 text-right">
                            <StatusBadge
                              variant="chip"
                              status={pendingEssays > 0 ? 'Pending essay grade' : 'Submitted'}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                title="No completed exams yet"
                message="Take a published exam in this room to see your score history and timing summary."
              />
            )}
          </section>
        </div>

        {/* Right Context Rail */}
        <div className="space-y-6">
          {/* Study Materials + Practice Studio CTA */}
          <section className="rounded-[16px] border border-[#e2e8f0] bg-white p-5 shadow-[var(--shadow-soft-card)]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[17px] leading-[1.35] font-semibold text-[#142543]">
                  Study Materials
                </h2>
                <p className="mt-0.5 text-[13px] text-[#64748b]">
                  Everything you need to prepare.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectSection('materials')}
                className="cursor-pointer text-[13px] font-semibold text-[#2563eb] hover:underline"
              >
                View all →
              </button>
            </div>

            {materials.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {materials.slice(0, 3).map((material) => (
                  <div
                    key={material.id}
                    className="flex items-center justify-between gap-3 rounded-[12px] border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileText className="h-4 w-4 shrink-0 text-[#64748b]" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-[#142543]">
                          {material.originalFilename}
                        </p>
                        <p className="text-[11.5px] text-[#64748b]">
                          {(material.extractedTextLength || 0).toLocaleString()} chars
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenMaterialReader?.(material.id)}
                      className="shrink-0 cursor-pointer rounded-[8px] border border-[#e2e8f0] bg-white px-2.5 py-1 text-[12px] font-semibold text-[#142543] transition hover:border-[#2563eb]/40 hover:text-[#2563eb]"
                    >
                      Read
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-4">
                <EmptyState
                  title="No study materials yet"
                  message="Your proctor has not uploaded materials for this room yet."
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => onSelectSection('optional-practice')}
              className="mt-4 flex w-full cursor-pointer items-center justify-between gap-3 rounded-[12px] border border-[#a7f3d0] bg-[#ecfdf5]/75 px-4 py-3 text-left transition hover:bg-[#ecfdf5]"
            >
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 shrink-0 text-[#0f766e]" aria-hidden="true" />
                <div>
                  <p className="text-[13.5px] font-semibold text-[#0f766e]">AI Practice Studio</p>
                  <p className="text-[12px] text-[#0f766e]/80">
                    Practice at your pace. No grades.
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#0f766e]" aria-hidden="true" />
            </button>
          </section>

          {/* Room Details Card */}
          <section className="rounded-[16px] border border-[#e2e8f0] bg-white p-5 shadow-[var(--shadow-soft-card)]">
            <h2 className="text-[17px] leading-[1.35] font-semibold text-[#142543]">
              Room Details
            </h2>
            <div className="mt-3 space-y-1">
              <p className="text-[14px] font-semibold text-[#142543]">
                {room?.proctorName || 'Room proctor'}
              </p>
              <p className="text-[12.5px] text-[#64748b]">Proctor · {room?.title}</p>
            </div>
            <p className="mt-3 text-[13px] leading-[1.5] text-[#64748b]">
              {room?.description ||
                'Review shared study materials and complete published assessments in this room.'}
            </p>
            <div className="mt-4 flex items-start gap-2 border-t border-[#f1f5f9] pt-3.5 text-[12px] leading-[1.45] text-[#64748b]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0d9488]" aria-hidden="true" />
              <span>
                Find a quiet space. Check your connection. Your progress starts with one focused
                step.
              </span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
