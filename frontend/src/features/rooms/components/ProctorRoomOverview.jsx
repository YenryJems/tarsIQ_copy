import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  FileText,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import EmptyState from '@/components/ui/EmptyState';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import {
  computeAttemptMetrics,
  formatAvgSeconds,
} from '@/features/attempts/utils/attemptMetrics';

// ---------- Chart tooltip ----------

function ClassOverviewTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-md">
      <p className="font-semibold text-slate-900">{point.quizTitle}</p>
      <p className="mt-1 font-bold text-blue-600">Average score: {point.averageScore}%</p>
      <p className="text-teal-700">
        Submissions: {point.submissions} {point.submissions === 1 ? 'attempt' : 'attempts'}
      </p>
    </div>
  );
}

// ---------- Left column cards ----------

function ReviewQueueCard({ reviewQueue, urgentCount, onSelectSection }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {urgentCount > 0 ? 'Needs Your Review' : 'Recent Submissions'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">Human judgment, where it matters most.</p>
        </div>
        <StatusBadge
          variant="chip"
          status={urgentCount > 0 ? 'Needs Watching' : 'Verified'}
          label={urgentCount > 0 ? `${urgentCount} pending` : 'All caught up'}
        />
      </div>

      {reviewQueue.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-y border-slate-200 text-xs font-bold tracking-wider text-slate-500 uppercase">
                <th className="py-2.5 pr-4">Student / Exam</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Pace</th>
                <th className="py-2.5 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reviewQueue.slice(0, 4).map((attempt) => {
                const metrics = computeAttemptMetrics(attempt);
                const hasPendingEssay = Number(attempt.pendingManualGradeCount || 0) > 0;
                const badgeStatus =
                  attempt.triageStatus === 'NEEDS_WATCHING'
                    ? 'NEEDS_WATCHING'
                    : hasPendingEssay
                      ? 'Pending essay'
                      : 'VERIFIED';

                return (
                  <tr key={attempt.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-900">
                        {attempt.testTakerName || attempt.testTakerEmail || 'Test taker'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {attempt.quizTitle || `Quiz #${attempt.quizId}`}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge variant="chip" status={badgeStatus} />
                    </td>
                    <td className="px-3 py-3 text-slate-500 tabular-nums">
                      {formatAvgSeconds(metrics.averageFinishTimeSeconds)}/item
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectSection('review-attempts')}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-900 hover:underline"
                      >
                        <span>Review</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          title="No submissions yet"
          message="Student attempts, flagged pacing signals, and essay responses will appear here once test takers submit an exam."
        />
      )}
    </section>
  );
}

function ClassScoreChartCard({
  quizzes,
  selectedQuizId,
  onSelectQuizId,
  filteredAttemptsCount,
  classAveragePercent,
  chartSeries,
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Class Score &amp; Submission Overview
          </h2>
          <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
            <div>
              <p className="text-xs text-slate-500">Average score</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {filteredAttemptsCount > 0 ? `${classAveragePercent}%` : '—'}
              </p>
            </div>
            <span className="text-xs font-semibold text-teal-700">
              {filteredAttemptsCount > 0
                ? `${filteredAttemptsCount} submitted ${
                    filteredAttemptsCount === 1 ? 'attempt' : 'attempts'
                  }`
                : 'Awaiting first submission'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-600">
            Score
          </span>
          <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-teal-700">
            Submitted
          </span>
          <select
            aria-label="Filter class overview by quiz"
            value={selectedQuizId}
            onChange={(event) => onSelectQuizId(event.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-blue-600"
          >
            <option value="ALL">All quizzes</option>
            {(quizzes || []).map((q) => (
              <option key={q.id} value={String(q.id)}>
                {q.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {chartSeries.length > 0 ? (
        <div className="mt-4 h-[210px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartSeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="shortTitle"
                tickLine={false}
                axisLine={false}
                tick={{ fill: '#64748b', fontSize: 12 }}
              />
              <YAxis
                domain={[0, 100]}
                ticks={[0, 50, 100]}
                tickFormatter={(v) => `${v}%`}
                tickLine={false}
                axisLine={false}
                tick={{ fill: '#64748b', fontSize: 12 }}
                width={40}
              />
              <Tooltip content={<ClassOverviewTooltip />} />
              <Bar dataKey="submissionBar" fill="#d1fae5" radius={[6, 6, 0, 0]} maxBarSize={44} />
              <Line
                type="monotone"
                dataKey="averageScore"
                stroke="#2563eb"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#fff', stroke: '#2563eb', strokeWidth: 2 }}
                activeDot={{ r: 6, fill: '#2563eb', stroke: '#fff', strokeWidth: 2 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="mt-4">
          <EmptyState
            title="No attempt metrics yet"
            message="Publish an exam and collect submissions to visualize class accuracy and volume."
          />
        </div>
      )}
    </section>
  );
}

// ---------- Right rail cards ----------

function ActionQueueCard({ flaggedCount, totalPendingEssays, draftQuizzes, onSelectSection }) {
  const items = [
    {
      key: 'flagged',
      count: flaggedCount,
      title: 'Flagged attempts',
      subtitle: flaggedCount > 0 ? 'Awaiting your triage' : 'No active triage flags',
      badgeClass: flaggedCount > 0 ? 'bg-amber-50 text-amber-700' : 'bg-slate-50 text-slate-500',
      actionLabel: 'Review attempts →',
      actionClass: 'text-amber-700',
      targetSection: 'review-attempts',
    },
    {
      key: 'essays',
      count: totalPendingEssays,
      title: 'Essay responses',
      subtitle: totalPendingEssays > 0 ? 'Ready for a human grade' : 'All essay items graded',
      badgeClass:
        totalPendingEssays > 0 ? 'bg-blue-50 text-blue-600' : 'bg-slate-50 text-slate-500',
      actionLabel: 'Grade essays →',
      actionClass: 'text-blue-600',
      targetSection: 'review-attempts',
    },
    {
      key: 'drafts',
      count: draftQuizzes,
      title: 'Draft exams',
      subtitle: draftQuizzes > 0 ? 'Ready to verify & publish' : 'All room exams published',
      badgeClass: 'bg-slate-50 text-slate-500',
      actionLabel: 'Open studio →',
      actionClass: 'text-blue-600',
      targetSection: 'studio',
    },
  ];

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-base font-semibold text-slate-900">Action Queue</h2>
      <p className="mt-0.5 text-xs text-slate-500">A few focused next steps.</p>

      <div className="mt-4 divide-y divide-slate-100">
        {items.map((item) => (
          <div
            key={item.key}
            className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
          >
            <div className="flex items-center gap-3">
              <span
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-bold tabular-nums ${item.badgeClass}`}
              >
                {String(item.count).padStart(2, '0')}
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                <p className="text-xs text-slate-500">{item.subtitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectSection(item.targetSection)}
              className={`shrink-0 cursor-pointer text-xs font-semibold hover:underline ${item.actionClass}`}
            >
              {item.actionLabel}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

function StudyMaterialsCard({ materials, onSelectSection }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">Study Materials</h2>
        <button
          type="button"
          onClick={() => onSelectSection('materials')}
          className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          + Upload
        </button>
      </div>

      <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
        <StatusBadge variant="chip" status="Extracted" label="Ready for AI" />
        <span>
          {materials.length} {materials.length === 1 ? 'file' : 'files'} in this room
        </span>
      </div>

      {materials.length > 0 ? (
        <div className="mt-4 space-y-2.5">
          {materials.slice(0, 3).map((material) => (
            <div
              key={material.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <FileText className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {material.originalFilename}
                  </p>
                  <p className="text-xs text-slate-500">
                    {(material.extractedTextLength || 0).toLocaleString()} chars extracted
                  </p>
                </div>
              </div>
              <StatusBadge
                status={material.status === 'COMPLETED' ? 'Extracted' : material.status}
                variant="chip"
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-4">
          <EmptyState
            title="No materials uploaded yet"
            message="Upload a PDF, image, or TXT file to power grounded AI exams."
            actionLabel="Upload material"
            onAction={() => onSelectSection('materials')}
          />
        </div>
      )}

      <button
        type="button"
        onClick={() => onSelectSection('materials')}
        className="mt-4 inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
      >
        View all materials →
      </button>
    </section>
  );
}

// ---------- Main overview ----------

export default function ProctorRoomOverview({
  room,
  materials = [],
  quizzes = [],
  attempts = [],
  onSelectSection,
}) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [selectedQuizId, setSelectedQuizId] = useState('ALL');

  const members = useMemo(
    () =>
      (room?.members || []).filter(
        (m) => !m?.membershipStatus || m.membershipStatus === 'ACTIVE'
      ),
    [room?.members]
  );

  const completedMaterials = materials.filter((m) => m.status === 'COMPLETED').length;
  const publishedQuizzes = quizzes.filter((q) => q.published).length;
  const draftQuizzes = quizzes.length - publishedQuizzes;

  const flaggedAttempts = useMemo(
    () => (attempts || []).filter((a) => a.triageStatus === 'NEEDS_WATCHING'),
    [attempts]
  );

  const pendingEssayAttempts = useMemo(
    () => (attempts || []).filter((a) => Number(a.pendingManualGradeCount || 0) > 0),
    [attempts]
  );

  const totalPendingEssays = useMemo(
    () =>
      (attempts || []).reduce(
        (sum, a) => sum + Math.max(0, Number(a.pendingManualGradeCount || 0)),
        0
      ),
    [attempts]
  );

  const reviewQueue = useMemo(() => {
    const priorityMap = new Map();
    flaggedAttempts.forEach((a) => priorityMap.set(a.id, a));
    pendingEssayAttempts.forEach((a) => {
      if (!priorityMap.has(a.id)) priorityMap.set(a.id, a);
    });
    const urgent = Array.from(priorityMap.values());
    return urgent.length > 0 ? urgent : (attempts || []).slice(0, 4);
  }, [attempts, flaggedAttempts, pendingEssayAttempts]);

  const urgentCount = useMemo(
    () =>
      new Set([
        ...flaggedAttempts.map((a) => a.id),
        ...pendingEssayAttempts.map((a) => a.id),
      ]).size,
    [flaggedAttempts, pendingEssayAttempts]
  );

  const filteredAttempts = useMemo(() => {
    if (selectedQuizId === 'ALL') return attempts || [];
    return (attempts || []).filter((a) => String(a.quizId) === String(selectedQuizId));
  }, [attempts, selectedQuizId]);

  const classAveragePercent = useMemo(() => {
    const valid = filteredAttempts.filter((a) => Number(a.totalQuestions || 0) > 0);
    if (!valid.length) return 0;
    const sum = valid.reduce(
      (acc, a) => acc + (Number(a.score || 0) / Number(a.totalQuestions)) * 100,
      0
    );
    return Math.round(sum / valid.length);
  }, [filteredAttempts]);

  const chartSeries = useMemo(() => {
    if (!filteredAttempts.length) return [];
    const grouped = new Map();
    filteredAttempts.forEach((attempt) => {
      const key = String(attempt.quizId);
      const totalQ = Number(attempt.totalQuestions || 0);
      const pct = totalQ > 0 ? (Number(attempt.score || 0) / totalQ) * 100 : 0;
      const quizTitle = attempt.quizTitle || `Quiz #${key}`;
      const existing = grouped.get(key) || {
        quizId: key,
        quizTitle,
        shortTitle: quizTitle.length > 14 ? `${quizTitle.slice(0, 12)}…` : quizTitle,
        sumPct: 0,
        submissions: 0,
      };
      existing.sumPct += pct;
      existing.submissions += 1;
      grouped.set(key, existing);
    });

    const maxSubs = Math.max(1, ...Array.from(grouped.values()).map((g) => g.submissions));
    return Array.from(grouped.values()).map((entry) => ({
      ...entry,
      averageScore: Math.round(entry.sumPct / entry.submissions),
      submissionBar: Math.round((entry.submissions / maxSubs) * 85),
    }));
  }, [filteredAttempts]);

  const handleCopyCode = () => {
    if (!room?.joinCode) return;
    navigator.clipboard?.writeText(room.joinCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-wider text-blue-600 uppercase">
            Proctor workspace
          </p>
          <h1 className="mt-1 truncate text-2xl font-bold text-slate-900 sm:text-3xl">
            {room?.title}
          </h1>
          <div className="mt-2.5 flex flex-wrap items-center gap-3 text-sm text-slate-500">
            {room?.joinCode && (
              <button
                type="button"
                onClick={handleCopyCode}
                aria-label={`Copy join code ${room.joinCode}`}
                className="group inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 shadow-xs hover:border-blue-300 hover:bg-blue-50/40"
              >
                <span className="text-xs font-semibold text-slate-500">Join code</span>
                <span aria-hidden="true" className="h-3.5 w-px bg-slate-200" />
                <span className="font-mono text-sm font-bold tracking-widest text-slate-900 group-hover:text-blue-600">
                  {room.joinCode}
                </span>
                {copiedCode ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-xs font-semibold text-teal-700">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Copied
                  </span>
                ) : (
                  <Copy
                    className="h-4 w-4 text-slate-500 group-hover:text-blue-600"
                    aria-hidden="true"
                  />
                )}
              </button>
            )}
            <span>
              {members.length} {members.length === 1 ? 'learner' : 'learners'} · Created by you
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onSelectSection('materials')}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
          >
            Manage materials
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('studio')}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Generate exam
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Enrolled Test Takers"
          value={members.length}
          detail="Across this room"
          icon={Users}
          tone="blue"
          onClick={() => onSelectSection('participants')}
        />
        <StatCard
          label="Active Exams"
          value={publishedQuizzes}
          detail={`${draftQuizzes} ${draftQuizzes === 1 ? 'draft' : 'drafts'} in Exam studio`}
          icon={FileText}
          tone="blue"
          onClick={() => onSelectSection('studio')}
        />
        <StatCard
          label="Needs Attention"
          value={`${flaggedAttempts.length} flagged`}
          detail={`${totalPendingEssays} ${totalPendingEssays === 1 ? 'essay' : 'essays'} to grade`}
          icon={AlertTriangle}
          tone={flaggedAttempts.length > 0 || totalPendingEssays > 0 ? 'attention' : 'default'}
          onClick={() => onSelectSection('review-attempts')}
        />
        <StatCard
          label="Room Materials"
          value={`${completedMaterials} ready`}
          detail="Available for grounded AI"
          icon={BookOpen}
          tone="teal"
          onClick={() => onSelectSection('materials')}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.65fr_1fr]">
        <div className="space-y-6">
          <ReviewQueueCard
            reviewQueue={reviewQueue}
            urgentCount={urgentCount}
            onSelectSection={onSelectSection}
          />
          <ClassScoreChartCard
            quizzes={quizzes}
            selectedQuizId={selectedQuizId}
            onSelectQuizId={setSelectedQuizId}
            filteredAttemptsCount={filteredAttempts.length}
            classAveragePercent={classAveragePercent}
            chartSeries={chartSeries}
          />
        </div>

        <div className="space-y-6">
          <ActionQueueCard
            flaggedCount={flaggedAttempts.length}
            totalPendingEssays={totalPendingEssays}
            draftQuizzes={draftQuizzes}
            onSelectSection={onSelectSection}
          />
          <StudyMaterialsCard materials={materials} onSelectSection={onSelectSection} />
        </div>
      </div>
    </div>
  );
}
