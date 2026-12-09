export function formatDurationSeconds(seconds) {
  const safe = Math.max(0, Math.round(Number(seconds) || 0));
  if (safe < 60) return `${safe}s`;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

export function formatAvgSeconds(seconds) {
  const num = Number(seconds);
  if (!Number.isFinite(num) || num <= 0) return '0s';
  return `${Number.isInteger(num) ? num : num.toFixed(1)}s`;
}

export function computeAttemptMetrics(attempt) {
  const answers = attempt?.answers || [];
  const microDefenses = attempt?.microDefenses || [];

  const totalTimeSeconds =
    typeof attempt?.totalTimeSeconds === 'number'
      ? attempt.totalTimeSeconds
      : answers.reduce((sum, a) => sum + Math.max(0, Number(a.timeSpentSeconds) || 0), 0);

  const nonBlankCount = answers.filter((a) => {
    const hasOption =
      a.selectedOption !== null &&
      a.selectedOption !== undefined &&
      String(a.selectedOption).trim() !== '';
    const hasText =
      a.answerText !== null &&
      a.answerText !== undefined &&
      String(a.answerText).trim() !== '';
    return hasOption || hasText;
  }).length;

  const answeredCount =
    typeof attempt?.answeredQuestionsCount === 'number'
      ? attempt.answeredQuestionsCount
      : nonBlankCount > 0
        ? nonBlankCount
        : answers.length;

  const averageFinishTimeSeconds =
    typeof attempt?.averageFinishTimeSeconds === 'number'
      ? attempt.averageFinishTimeSeconds
      : answeredCount > 0
        ? Math.round((totalTimeSeconds / answeredCount) * 10) / 10
        : 0;

  const expectedTimes = answers
    .map((a) => Number(a.expectedTimeSeconds))
    .filter((n) => Number.isFinite(n) && n > 0);
  const expectedAvgSeconds =
    expectedTimes.length > 0
      ? Math.round((expectedTimes.reduce((sum, v) => sum + v, 0) / expectedTimes.length) * 10) / 10
      : null;

  const flaggedAnswerCount = answers.filter((a) => a.flagged || a.flagReason).length;
  const flaggedDefenseCount = microDefenses.filter((m) => m.aiFlaggedImplausible).length;
  const tabSwitches = Number(attempt?.totalTabSwitches) || 0;
  const fullscreenExits =
    typeof attempt?.totalFullscreenExits === 'number'
      ? attempt.totalFullscreenExits
      : answers.reduce((sum, a) => sum + Math.max(0, Number(a.fullscreenExits) || 0), 0);
  const signalCount =
    flaggedAnswerCount +
    flaggedDefenseCount +
    (tabSwitches > 0 && flaggedAnswerCount === 0 ? 1 : 0) +
    (fullscreenExits > 0 && flaggedAnswerCount === 0 ? 1 : 0);

  const totalQuestions = Math.max(0, Number(attempt?.totalQuestions) || 0);
  const scorePercent =
    totalQuestions > 0 ? Math.round(((Number(attempt?.score) || 0) / totalQuestions) * 100) : 0;

  // MNAR-aware pace indicator: rapid wrong guessing is not flagged as an abnormally fast pace.
  const hasHighAccuracyOrFlaggedCorrect =
    scorePercent >= 50 || answers.some((a) => Boolean(a.correct) && Boolean(a.flagged));
  const isFastPace = Boolean(
    hasHighAccuracyOrFlaggedCorrect &&
      expectedAvgSeconds &&
      averageFinishTimeSeconds > 0 &&
      averageFinishTimeSeconds < expectedAvgSeconds * 0.45
  );

  return {
    totalTimeSeconds,
    answeredCount,
    averageFinishTimeSeconds,
    expectedAvgSeconds,
    flaggedAnswerCount,
    flaggedDefenseCount,
    tabSwitches,
    fullscreenExits,
    signalCount,
    scorePercent,
    isFastPace,
  };
}

export function buildAccuracyTrendSeries(attempts = []) {
  const valid = (attempts || [])
    .filter((a) => a && Number(a.totalQuestions || 0) > 0)
    .map((a) => {
      const ts = a.submittedAt ? new Date(a.submittedAt).getTime() : 0;
      const validTs = Number.isFinite(ts) ? ts : 0;
      const total = Number(a.totalQuestions || 0);
      const score = Number(a.score || 0);
      const accuracy = total > 0 ? Math.round((score / total) * 100) : 0;
      return { attempt: a, ts: validTs, score, totalQuestions: total, accuracy };
    })
    .sort((a, b) => a.ts - b.ts || Number(a.attempt.id || 0) - Number(b.attempt.id || 0));

  const dateCounts = new Map();
  valid.forEach(({ ts }) => {
    const dayKey = ts
      ? new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
      : 'Exam';
    dateCounts.set(dayKey, (dateCounts.get(dayKey) || 0) + 1);
  });

  const seenPerDay = new Map();
  return valid.map(({ attempt, ts, score, totalQuestions, accuracy }, index) => {
    const baseDate = ts
      ? new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
      : `Exam ${index + 1}`;
    const countOnDay = dateCounts.get(baseDate) || 1;
    const occurrence = (seenPerDay.get(baseDate) || 0) + 1;
    seenPerDay.set(baseDate, occurrence);

    const xLabel = countOnDay > 1 ? `${baseDate} (#${occurrence})` : baseDate;
    const fullDateLabel = ts
      ? new Date(ts).toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        })
      : 'Submitted';

    return {
      id: attempt.id,
      assessment: xLabel,
      quizTitle: attempt.quizTitle || `Exam #${attempt.quizId || index + 1}`,
      dateLabel: fullDateLabel,
      score,
      totalQuestions,
      accuracy,
    };
  });
}
