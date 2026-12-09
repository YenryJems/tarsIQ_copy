import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import EmptyState from '@/components/ui/EmptyState';
import ErrorState from '@/components/ui/ErrorState';
import LoadingState from '@/components/ui/LoadingState';
import StatCard from '@/components/ui/StatCard';
import { attemptApi } from '@/features/attempts';
import { formatDurationSeconds } from '@/features/attempts/utils/attemptMetrics';
import { toApiError } from '@/lib/httpClient';

// ---------- Labels & helpers ----------

const QUESTION_TYPE_LABELS = {
  MULTIPLE_CHOICE: 'Multiple choice',
  IDENTIFICATION: 'Identification',
  ESSAY: 'Open-ended essay',
};

function getMasteryBand(percent) {
  if (percent >= 80) return { label: 'Strong mastery', barClass: 'bg-teal-600' };
  if (percent >= 60) return { label: 'Steady progress', barClass: 'bg-blue-600' };
  return { label: 'Needs reinforcement', barClass: 'bg-amber-500' };
}

function getPaceAlignment(avgSpent, avgExpected) {
  if (!avgExpected || avgExpected <= 0) {
    return { paceLabel: 'Recorded', toneClass: 'text-slate-500' };
  }
  const ratio = avgSpent / avgExpected;
  if (ratio < 0.5) return { paceLabel: 'Rapid pace', toneClass: 'text-blue-600' };
  if (ratio <= 1.15) return { paceLabel: 'On pace', toneClass: 'text-teal-700' };
  return { paceLabel: 'Extended time', toneClass: 'text-amber-700' };
}

function truncateQuestion(text, maxLength = 110) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length <= maxLength ? clean : `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}

// ---------- Analytics calculation ----------

function computeRoomInsights(filteredAttempts, selectedQuizId) {
  const total = filteredAttempts.length;
  if (total === 0) {
    return {
      totalAttempts: 0,
      averageScorePercent: 0,
      averageScoreLabel: '0%',
      verifiedCount: 0,
      needsWatchingCount: 0,
      pendingManualGrades: 0,
      masteryStyle: 'formats',
      masteryRows: [],
      missedQuestions: [],
      pacingRows: [],
      nextSteps: [],
    };
  }

  let sumPct = 0;
  let totalDurationSeconds = 0;
  let pendingManualGrades = 0;

  const quizStatsMap = new Map();
  const typeStatsMap = new Map();
  const questionStatsMap = new Map();

  filteredAttempts.forEach((attempt) => {
    const denom = Number(attempt.totalQuestions || 0);
    const pct = denom > 0 ? (Number(attempt.score || 0) / denom) * 100 : 0;
    sumPct += pct;
    totalDurationSeconds += Math.max(0, Number(attempt.totalTimeSeconds || 0));
    pendingManualGrades += Math.max(0, Number(attempt.pendingManualGradeCount || 0));

    const qKey = String(attempt.quizId ?? attempt.quizTitle ?? 'quiz');
    const existingQuiz = quizStatsMap.get(qKey) || {
      id: qKey,
      label: attempt.quizTitle || 'Untitled exam',
      attemptsCount: 0,
      sumPct: 0,
    };
    existingQuiz.attemptsCount += 1;
    existingQuiz.sumPct += pct;
    quizStatsMap.set(qKey, existingQuiz);

    (attempt.answers || []).forEach((answer, idx) => {
      const typeKey = answer.questionType || 'MULTIPLE_CHOICE';
      const isUngradedEssay = typeKey === 'ESSAY' && !answer.manuallyGraded;
      const spent = Math.max(0, Number(answer.timeSpentSeconds || 0));
      const expected = Math.max(0, Number(answer.expectedTimeSeconds || 30));

      const tStat = typeStatsMap.get(typeKey) || {
        typeKey,
        label: QUESTION_TYPE_LABELS[typeKey] || typeKey,
        totalCount: 0,
        gradedCount: 0,
        correctCount: 0,
        sumSpent: 0,
        sumExpected: 0,
      };
      tStat.totalCount += 1;
      tStat.sumSpent += spent;
      tStat.sumExpected += expected;
      if (!isUngradedEssay) {
        tStat.gradedCount += 1;
        if (answer.correct) tStat.correctCount += 1;
      }
      typeStatsMap.set(typeKey, tStat);

      if (!isUngradedEssay) {
        const qId = String(answer.questionId ?? `${qKey}-${idx}`);
        const qStat = questionStatsMap.get(qId) || {
          id: qId,
          order: answer.questionOrder || idx + 1,
          quizTitle: attempt.quizTitle || 'Exam',
          questionText: answer.questionText || `Question ${idx + 1}`,
          questionType: QUESTION_TYPE_LABELS[typeKey] || 'Question',
          gradedCount: 0,
          missedCount: 0,
          sumSpent: 0,
        };
        qStat.gradedCount += 1;
        if (!answer.correct) qStat.missedCount += 1;
        qStat.sumSpent += spent;
        questionStatsMap.set(qId, qStat);
      }
    });
  });

  const avgPct = Math.round(sumPct / total);
  const safeAvg = Number.isFinite(avgPct) ? avgPct : 0;
  const verifiedCount = filteredAttempts.filter((a) => a.triageStatus === 'VERIFIED').length;
  const needsWatchingCount = filteredAttempts.filter(
    (a) => a.triageStatus === 'NEEDS_WATCHING'
  ).length;

  const quizRows = Array.from(quizStatsMap.values()).map((q) => {
    const masteryPercent = Math.round(q.sumPct / q.attemptsCount);
    return {
      id: `quiz-${q.id}`,
      title: q.label,
      subtitle: `${q.attemptsCount} ${q.attemptsCount === 1 ? 'attempt' : 'attempts'}`,
      masteryPercent,
      ...getMasteryBand(masteryPercent),
    };
  });

  const formatRows = Array.from(typeStatsMap.values())
    .filter((t) => t.gradedCount > 0)
    .map((t) => {
      const masteryPercent = Math.round((t.correctCount / t.gradedCount) * 100);
      return {
        id: `type-${t.typeKey}`,
        title: t.label,
        subtitle: `${t.correctCount}/${t.gradedCount} correct`,
        masteryPercent,
        ...getMasteryBand(masteryPercent),
      };
    });

  const masteryStyle = selectedQuizId === 'ALL' && quizRows.length > 1 ? 'exams' : 'formats';
  const masteryRows =
    masteryStyle === 'exams' ? quizRows : formatRows.length > 0 ? formatRows : quizRows;

  const missedQuestions = Array.from(questionStatsMap.values())
    .filter((q) => q.gradedCount > 0 && q.missedCount > 0)
    .map((q) => ({
      ...q,
      missPercent: Math.round((q.missedCount / q.gradedCount) * 100),
      avgSeconds: Math.round(q.sumSpent / q.gradedCount),
    }))
    .sort((a, b) => b.missPercent - a.missPercent || b.missedCount - a.missedCount || a.order - b.order)
    .slice(0, 4);

  const pacingRows = Array.from(typeStatsMap.values()).map((t) => {
    const avgSpent = Math.round(t.sumSpent / t.totalCount);
    const avgExpected = Math.round(t.sumExpected / t.totalCount);
    return {
      key: t.typeKey,
      label: t.label,
      count: t.totalCount,
      avgSpent,
      avgExpected,
      ...getPaceAlignment(avgSpent, avgExpected),
    };
  });

  const nextSteps = [];
  if (pendingManualGrades > 0) {
    nextSteps.push({
      id: 'pending-grades',
      text: `${pendingManualGrades} open-ended ${pendingManualGrades === 1 ? 'response is' : 'responses are'} awaiting manual grading before final scores settle.`,
      actionLabel: 'Grade in Results & review',
      section: 'review-attempts',
    });
  }
  if (needsWatchingCount > 0) {
    nextSteps.push({
      id: 'triage',
      text: `${needsWatchingCount} ${needsWatchingCount === 1 ? 'attempt has' : 'attempts have'} timing or focus signals queued for human proctor triage.`,
      actionLabel: 'Open Results & review',
      section: 'review-attempts',
    });
  }
  if (missedQuestions.length > 0) {
    const topMissed = missedQuestions[0];
    nextSteps.push({
      id: 'top-missed',
      text: `Question #${topMissed.order} ("${truncateQuestion(topMissed.questionText, 76)}") had the highest miss rate at ${topMissed.missPercent}% (${topMissed.missedCount}/${topMissed.gradedCount} missed).`,
    });
  }
  if (safeAvg < 70) {
    nextSteps.push({
      id: 'reinforce',
      text: `Current average is ${safeAvg}% across ${total} ${total === 1 ? 'submission' : 'submissions'}. Consider reviewing missed items in class or generating a short follow-up quiz.`,
      actionLabel: 'Open Exam studio',
      section: 'studio',
    });
  } else {
    const avgDuration = Math.round(totalDurationSeconds / total);
    nextSteps.push({
      id: 'healthy',
      text: `Learners are averaging ${safeAvg}% with a mean completion time of ${formatDurationSeconds(avgDuration)}.`,
    });
  }

  return {
    totalAttempts: total,
    averageScorePercent: safeAvg,
    averageScoreLabel: `${safeAvg}%`,
    verifiedCount,
    needsWatchingCount,
    pendingManualGrades,
    masteryStyle,
    masteryRows,
    missedQuestions,
    pacingRows,
    nextSteps,
  };
}

// ---------- Insight cards ----------

function MasteryBreakdownCard({ analytics }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">
          {analytics.masteryStyle === 'exams' ? 'Accuracy by exam' : 'Accuracy by question format'}
        </h2>
        <span className="text-xs text-slate-500">
          {analytics.totalAttempts} {analytics.totalAttempts === 1 ? 'submission' : 'submissions'}
        </span>
      </div>

      {analytics.masteryRows.length > 0 ? (
        <div className="mt-5 space-y-4">
          {analytics.masteryRows.map((row) => (
            <div key={row.id} className="space-y-2">
              <div className="flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0 truncate">
                  <span className="font-semibold text-slate-900">{row.title}</span>
                  <span className="ml-2 text-xs text-slate-400">{row.subtitle}</span>
                </div>
                <span className="shrink-0 font-medium text-slate-600 tabular-nums">
                  {row.masteryPercent}% · {row.label}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${row.barClass}`}
                  style={{ width: `${Math.max(row.masteryPercent, 3)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-4 text-sm text-slate-500">
          Responses are awaiting manual grading before accuracy percentages can be calculated.
        </p>
      )}
    </section>
  );
}

function MissedQuestionsCard({ missedQuestions }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">Most missed questions</h2>
        <span className="text-xs text-slate-500">From submitted exams</span>
      </div>

      {missedQuestions.length > 0 ? (
        <div className="mt-4 divide-y divide-slate-100">
          {missedQuestions.map((item) => (
            <div key={item.id} className="py-3.5 first:pt-1 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium text-slate-900">
                  <span className="mr-1.5 font-mono text-xs font-bold text-slate-500">
                    Q{item.order}.
                  </span>
                  {truncateQuestion(item.questionText, 120)}
                </p>
                <span className="shrink-0 rounded-lg bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 tabular-nums">
                  {item.missPercent}% missed
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {item.missedCount} of {item.gradedCount} incorrect · {item.questionType} · Avg{' '}
                {item.avgSeconds}s spent
              </p>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-5 flex items-center gap-2.5 text-sm text-teal-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Zero missed questions across graded responses in this scope.</span>
        </div>
      )}
    </section>
  );
}

function PacingBreakdownCard({ pacingRows }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">Response time vs. expected pace</h2>
        <span className="text-xs text-slate-500">Per question type</span>
      </div>

      {pacingRows.length > 0 ? (
        <div className="mt-4 divide-y divide-slate-100">
          {pacingRows.map((row) => (
            <div
              key={row.key}
              className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm first:pt-1 last:pb-0"
            >
              <div>
                <span className="font-semibold text-slate-900">{row.label}</span>
                <span className="ml-2 text-xs text-slate-400">
                  ({row.count} {row.count === 1 ? 'response' : 'responses'})
                </span>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-slate-500 tabular-nums">
                  Avg {row.avgSpent}s <span className="text-slate-300">/</span> {row.avgExpected}s
                  expected
                </span>
                <span className={`font-semibold ${row.toneClass}`}>{row.paceLabel}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-4 text-sm text-slate-500">No per-question timing telemetry recorded yet.</p>
      )}
    </section>
  );
}

function RecommendedNextStepsCard({ nextSteps, onSelectSection }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-base font-semibold text-slate-900">Recommended next steps</h2>

      <ul className="mt-4 divide-y divide-slate-100">
        {nextSteps.map((step) => (
          <li
            key={step.id}
            className="flex flex-col justify-between gap-2 py-3.5 text-sm text-slate-600 first:pt-1 last:pb-0 sm:flex-row sm:items-center"
          >
            <span>{step.text}</span>
            {step.actionLabel && onSelectSection && (
              <button
                type="button"
                onClick={() => onSelectSection(step.section)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 self-start text-xs font-semibold text-blue-600 hover:text-blue-900 hover:underline sm:self-auto"
              >
                <span>{step.actionLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- Main tab ----------

export default function ProctorRoomInsightsTab({
  room,
  quizzes = [],
  attempts: initialAttempts,
  onSelectSection,
}) {
  const [selectedQuizId, setSelectedQuizId] = useState('ALL');

  const {
    data: fetchedAttempts,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['room-attempts-insights', String(room?.id)],
    queryFn: () => attemptApi.getRoomAttempts(room.id),
    enabled: Boolean(room?.id),
    initialData: Array.isArray(initialAttempts) ? initialAttempts : undefined,
    retry: false,
  });

  const attempts = useMemo(
    () => (Array.isArray(fetchedAttempts) ? fetchedAttempts : []),
    [fetchedAttempts]
  );

  const filteredAttempts = useMemo(() => {
    if (selectedQuizId === 'ALL') return attempts;
    return attempts.filter((a) => String(a.quizId) === String(selectedQuizId));
  }, [attempts, selectedQuizId]);

  const analytics = useMemo(
    () => computeRoomInsights(filteredAttempts, selectedQuizId),
    [filteredAttempts, selectedQuizId]
  );

  if (isLoading) return <LoadingState message="Loading room insights..." variant="page" />;

  if (isError) {
    return (
      <ErrorState
        title="Could not load room insights"
        message={toApiError(error).message}
        actionLabel="Try again"
        onAction={refetch}
      />
    );
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold tracking-wider text-blue-600 uppercase">Room insights</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            Class performance &amp; item analysis
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live score breakdown, missed questions, and response pacing for {room?.title}.
          </p>
        </div>

        {quizzes.length > 0 && (
          <div className="w-full sm:w-64">
            <label
              htmlFor="insights-quiz-filter"
              className="mb-1.5 block text-xs font-semibold text-slate-500"
            >
              Filter by exam
            </label>
            <select
              id="insights-quiz-filter"
              value={selectedQuizId}
              onChange={(event) => setSelectedQuizId(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-50"
            >
              <option value="ALL">All exams</option>
              {quizzes.map((q) => (
                <option key={q.id} value={String(q.id)}>
                  {q.title}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total attempts"
          value={analytics.totalAttempts}
          detail="Submitted in selected scope"
        />
        <StatCard
          label="Average score"
          value={analytics.averageScoreLabel}
          detail={
            analytics.pendingManualGrades > 0
              ? `${analytics.pendingManualGrades} open-ended pending grade`
              : 'Across graded questions'
          }
        />
        <StatCard
          label="Verified attempts"
          value={analytics.verifiedCount}
          detail="Confirmed by proctor or clean telemetry"
        />
        <StatCard
          label="Needs watching"
          value={analytics.needsWatchingCount}
          detail="Awaiting proctor triage"
          tone={analytics.needsWatchingCount > 0 ? 'attention' : 'Default'}
        />
      </div>

      {attempts.length === 0 ? (
        <EmptyState
          title="No attempts submitted yet"
          message={`Question-level accuracy and pacing insights for ${room?.title || 'this room'} will appear automatically as soon as a test taker submits an exam.`}
        />
      ) : filteredAttempts.length === 0 ? (
        <EmptyState
          title="No attempts for this exam yet"
          message="No test takers have submitted an attempt for the selected exam."
          actionLabel="Show all exams"
          onAction={() => setSelectedQuizId('ALL')}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            <MasteryBreakdownCard analytics={analytics} />
            <MissedQuestionsCard missedQuestions={analytics.missedQuestions} />
          </div>

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            <PacingBreakdownCard pacingRows={analytics.pacingRows} />
            <RecommendedNextStepsCard
              nextSteps={analytics.nextSteps}
              onSelectSection={onSelectSection}
            />
          </div>
        </>
      )}
    </div>
  );
}
