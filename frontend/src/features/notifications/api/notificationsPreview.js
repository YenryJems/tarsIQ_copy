export function formatRelativeTime(timestamp) {
  if (!timestamp) return 'Recently';
  const parsed = new Date(timestamp).getTime();
  if (!Number.isFinite(parsed) || parsed <= 0) return 'Recently';

  const diffSeconds = Math.max(0, Math.floor((Date.now() - parsed) / 1000));
  if (diffSeconds < 60) return 'Just now';

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;

  return new Date(parsed).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function buildRoomNotifications({
  room,
  attempts = [],
  materials = [],
  quizzes = [],
}) {
  if (!room?.id) return [];

  const items = [];
  const roomTitle = room.title || 'Untitled room';
  const isProctor = room.myRole === 'PROCTOR';

  if (isProctor) {
    (attempts || []).forEach((attempt) => {
      const submittedTs = attempt.submittedAt
        ? new Date(attempt.submittedAt).getTime()
        : 0;
      const learner = attempt.testTakerName || 'Participant';
      const examName = attempt.quizTitle || 'Assessment';
      const pendingManual = Math.max(0, Number(attempt.pendingManualGradeCount || 0));

      if (attempt.triageStatus === 'NEEDS_WATCHING') {
        items.push({
          id: `triage-${room.id}-${attempt.id}`,
          category: 'REVIEWS',
          roomId: room.id,
          roomTitle,
          title: `${learner} — attempt awaiting proctor review`,
          body: `${examName} (${attempt.score}/${attempt.totalQuestions}) has timing or focus signals to review.`,
          timestamp: formatRelativeTime(attempt.submittedAt),
          sortTime: submittedTs + 2,
          defaultUnread: true,
          targetSection: 'review-attempts',
          actionLabel: 'Review attempt',
        });
      }

      if (pendingManual > 0) {
        items.push({
          id: `manual-grade-${room.id}-${attempt.id}`,
          category: 'REVIEWS',
          roomId: room.id,
          roomTitle,
          title: `${pendingManual} open-ended ${pendingManual === 1 ? 'response needs' : 'responses need'} grading`,
          body: `${learner} submitted ${examName} in ${roomTitle}.`,
          timestamp: formatRelativeTime(attempt.submittedAt),
          sortTime: submittedTs + 1,
          defaultUnread: true,
          targetSection: 'review-attempts',
          actionLabel: 'Grade responses',
        });
      }

      if (attempt.triageStatus !== 'NEEDS_WATCHING' && pendingManual === 0) {
        items.push({
          id: `attempt-${room.id}-${attempt.id}`,
          category: 'EXAMS',
          roomId: room.id,
          roomTitle,
          title: `${learner} completed ${examName}`,
          body: `Scored ${attempt.score}/${attempt.totalQuestions} in ${roomTitle}.`,
          timestamp: formatRelativeTime(attempt.submittedAt),
          sortTime: submittedTs,
          defaultUnread: true,
          targetSection: 'review-attempts',
          actionLabel: 'View submission',
        });
      }
    });

    (materials || []).forEach((mat) => {
      const matTs = mat.createdAt ? new Date(mat.createdAt).getTime() : 0;
      if (mat.status === 'FAILED') {
        items.push({
          id: `mat-failed-${room.id}-${mat.id}`,
          category: 'SYSTEM',
          roomId: room.id,
          roomTitle,
          title: `Extraction failed: ${mat.originalFilename}`,
          body: `Text could not be extracted in ${roomTitle}. Check the PDF, TXT, PNG, or JPG file and try again.`,
          timestamp: formatRelativeTime(mat.createdAt),
          sortTime: matTs,
          defaultUnread: true,
          targetSection: 'materials',
          actionLabel: 'Open materials',
        });
      } else if (mat.status === 'COMPLETED') {
        items.push({
          id: `mat-ready-${room.id}-${mat.id}`,
          category: 'SYSTEM',
          roomId: room.id,
          roomTitle,
          title: `Material indexed: ${mat.originalFilename}`,
          body: `${Number(mat.extractedTextLength || 0).toLocaleString()} characters ready for exam generation.`,
          timestamp: formatRelativeTime(mat.createdAt),
          sortTime: matTs,
          defaultUnread: false,
          targetSection: 'materials',
          actionLabel: 'Open materials',
        });
      }
    });
  } else {
    const attemptedQuizIds = new Set(
      (attempts || []).map((a) => String(a.quizId))
    );
    const now = Date.now();

    (quizzes || []).forEach((quiz) => {
      if (!quiz.published) return;
      const quizTs = quiz.createdAt ? new Date(quiz.createdAt).getTime() : 0;
      const deadlinePassed =
        quiz.deadlineAt && new Date(quiz.deadlineAt).getTime() <= now;
      const alreadyAttempted = attemptedQuizIds.has(String(quiz.id));

      if (!alreadyAttempted && !deadlinePassed) {
        items.push({
          id: `quiz-open-${room.id}-${quiz.id}`,
          category: 'EXAMS',
          roomId: room.id,
          roomTitle,
          title: `Exam open: ${quiz.title}`,
          body: `${quiz.questionCount || 0} questions · ${quiz.timeLimitMinutes ?? 20} min time limit in ${roomTitle}.`,
          timestamp: formatRelativeTime(quiz.createdAt),
          sortTime: quizTs,
          defaultUnread: true,
          targetSection: 'exams',
          actionLabel: 'Open exam',
        });
      }
    });

    (attempts || []).forEach((attempt) => {
      const submittedTs = attempt.submittedAt
        ? new Date(attempt.submittedAt).getTime()
        : 0;
      const examName = attempt.quizTitle || 'Assessment';
      const pendingManual = Math.max(0, Number(attempt.pendingManualGradeCount || 0));

      if (attempt.reopenAllowed) {
        items.push({
          id: `reopen-${room.id}-${attempt.id}`,
          category: 'EXAMS',
          roomId: room.id,
          roomTitle,
          title: `Retake unlocked: ${examName}`,
          body: `Your proctor reopened this exam in ${roomTitle}.`,
          timestamp: formatRelativeTime(attempt.submittedAt),
          sortTime: submittedTs + 1,
          defaultUnread: true,
          targetSection: 'exams',
          actionLabel: 'Take retake',
        });
      }

      items.push({
        id: `my-attempt-${room.id}-${attempt.id}`,
        category: 'REVIEWS',
        roomId: room.id,
        roomTitle,
        title:
          pendingManual > 0
            ? `Submitted ${examName}`
            : `Result recorded: ${examName}`,
        body:
          pendingManual > 0
            ? `Auto-graded items: ${attempt.score}/${attempt.totalQuestions} · Open-ended grading in progress.`
            : `Score: ${attempt.score}/${attempt.totalQuestions} in ${roomTitle}.`,
        timestamp: formatRelativeTime(attempt.submittedAt),
        sortTime: submittedTs,
        defaultUnread: false,
        targetSection: 'exams',
        actionLabel: 'View result',
      });
    });

    (materials || []).forEach((mat) => {
      if (mat.status !== 'COMPLETED') return;
      const matTs = mat.createdAt ? new Date(mat.createdAt).getTime() : 0;
      items.push({
        id: `shared-mat-${room.id}-${mat.id}`,
        category: 'SYSTEM',
        roomId: room.id,
        roomTitle,
        title: `Study material shared: ${mat.originalFilename}`,
        body: `Available to read in ${roomTitle}.`,
        timestamp: formatRelativeTime(mat.createdAt),
        sortTime: matTs,
        defaultUnread: false,
        targetSection: 'materials',
        actionLabel: 'Read material',
      });
    });
  }

  return items.sort((a, b) => (b.sortTime || 0) - (a.sortTime || 0));
}
