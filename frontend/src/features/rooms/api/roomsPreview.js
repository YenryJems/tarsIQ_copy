import { ApiError } from '@/lib/httpClient';

export const ROOM_STATUS = {
  LIVE_EXAM: 'LIVE_EXAM',
  UPCOMING: 'UPCOMING',
  DRAFT: 'DRAFT',
  COMPLETED: 'COMPLETED',
  ARCHIVED: 'ARCHIVED',
};

export const ROOM_VISIBILITY_OPTIONS = [
  { value: 'CODE_ONLY', label: 'Join code required' },
  { value: 'LINK_AND_CODE', label: 'Invite link or code' },
];

export const CREATE_ROOM_DEFAULTS = {
  visibility: 'CODE_ONLY',
  timedAndRandomized: true,
  telemetryEnabled: true,
  microDefenseAndTriage: true,
};

const INVALID_CODES = new Set(['EXPIRED', 'REVOKED', 'INVALID']);

// Co-proctor invitation tokens until backend co-proctor endpoints are added.
const PROCTOR_INVITE_TOKENS = {
  'demo-proctor-invite': {
    token: 'demo-proctor-invite',
    roomId: 101,
    joinCode: 'BIO482',
    roomTitle: 'Biology certification',
    inviterName: 'Dr. Elena Santos',
    inviterEmail: 'e.santos@university.edu',
    restrictedEmail: null,
    expiresAtLabel: 'Expires in 48 hours',
    status: 'PENDING',
  },
  'restricted-proctor-invite': {
    token: 'restricted-proctor-invite',
    roomId: 102,
    joinCode: 'OS301A',
    roomTitle: 'Operating Systems — Final Lab',
    inviterName: 'Prof. Marcus Chen',
    inviterEmail: 'm.chen@university.edu',
    restrictedEmail: 'co.proctor@tarsiq.edu',
    expiresAtLabel: 'Expires in 24 hours',
    status: 'PENDING',
  },
};

export function getRoomMetadata(room, archivedIds = [], liveData = null) {
  const roomId = room?.id;
  const isArchived = Array.isArray(archivedIds) && archivedIds.includes(roomId);
  if (isArchived) {
    return {
      status: ROOM_STATUS.ARCHIVED,
      activeExamCount: 0,
      nextExamLabel: 'Archived room',
      latestScoreLabel: null,
      subtitle: 'Hidden from active rooms. Restore anytime to resume.',
    };
  }

  const isProctor = room?.myRole === 'PROCTOR';
  const quizzes = Array.isArray(liveData?.quizzes) ? liveData.quizzes : null;
  const attempts = Array.isArray(liveData?.attempts) ? liveData.attempts : [];

  if (isProctor) {
    if (quizzes) {
      const publishedCount = quizzes.filter((q) => q.published).length;
      const draftCount = quizzes.length - publishedCount;
      const needsReviewCount = attempts.filter(
        (a) =>
          a.triageStatus === 'NEEDS_WATCHING' ||
          Number(a.pendingManualGradeCount || 0) > 0
      ).length;

      if (publishedCount > 0) {
        return {
          status: ROOM_STATUS.LIVE_EXAM,
          activeExamCount: publishedCount,
          nextExamLabel:
            needsReviewCount > 0
              ? `${needsReviewCount} awaiting review`
              : `${publishedCount} published ${publishedCount === 1 ? 'exam' : 'exams'}`,
          latestScoreLabel: null,
          subtitle:
            room?.description ||
            `${publishedCount} published assessment${publishedCount === 1 ? '' : 's'} active in this room.`,
        };
      }

      if (draftCount > 0) {
        return {
          status: ROOM_STATUS.DRAFT,
          activeExamCount: 0,
          nextExamLabel: `${draftCount} exam ${draftCount === 1 ? 'draft' : 'drafts'}`,
          latestScoreLabel: null,
          subtitle:
            room?.description ||
            'Review questions and publish when ready for test takers.',
        };
      }

      return {
        status: ROOM_STATUS.DRAFT,
        activeExamCount: 0,
        nextExamLabel: 'No exams yet',
        latestScoreLabel: null,
        subtitle:
          room?.description ||
          'Upload study materials and create your first timed assessment.',
      };
    }

    if (typeof room?.publishedQuizCount === 'number') {
      const publishedCount = Number(room.publishedQuizCount || 0);
      const draftCount = Number(room.draftQuizCount || 0);
      const needsReviewCount = Number(room.needsReviewCount || 0);

      if (publishedCount > 0) {
        return {
          status: ROOM_STATUS.LIVE_EXAM,
          activeExamCount: publishedCount,
          nextExamLabel:
            needsReviewCount > 0
              ? `${needsReviewCount} awaiting review`
              : `${publishedCount} published ${publishedCount === 1 ? 'exam' : 'exams'}`,
          latestScoreLabel: null,
          subtitle:
            room?.description ||
            `${publishedCount} published assessment${publishedCount === 1 ? '' : 's'} active in this room.`,
        };
      }

      if (draftCount > 0) {
        return {
          status: ROOM_STATUS.DRAFT,
          activeExamCount: 0,
          nextExamLabel: `${draftCount} exam ${draftCount === 1 ? 'draft' : 'drafts'}`,
          latestScoreLabel: null,
          subtitle:
            room?.description ||
            'Review questions and publish when ready for test takers.',
        };
      }

      return {
        status: ROOM_STATUS.DRAFT,
        activeExamCount: 0,
        nextExamLabel: 'No exams yet',
        latestScoreLabel: null,
        subtitle:
          room?.description ||
          'Upload study materials and create your first timed assessment.',
      };
    }

    const createdLabel = room?.createdAt
      ? `Created ${new Date(room.createdAt).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
        })}`
      : 'Workspace ready';

    return {
      status: ROOM_STATUS.DRAFT,
      activeExamCount: 0,
      nextExamLabel: createdLabel,
      latestScoreLabel: null,
      subtitle:
        room?.description ||
        'Open workspace to manage study materials, exams, and participants.',
    };
  }

  // TEST_TAKER role — strictly real quiz & attempt state
  if (quizzes) {
    const now = Date.now();
    const publishedQuizzes = quizzes.filter((q) => q.published);
    const attemptedQuizIds = new Set(attempts.map((a) => String(a.quizId)));
    const openQuizzes = publishedQuizzes.filter(
      (q) =>
        !attemptedQuizIds.has(String(q.id)) &&
        (!q.deadlineAt || new Date(q.deadlineAt).getTime() > now)
    );

    if (openQuizzes.length > 0) {
      return {
        status: ROOM_STATUS.LIVE_EXAM,
        activeExamCount: openQuizzes.length,
        nextExamLabel: `${openQuizzes.length} ${openQuizzes.length === 1 ? 'exam' : 'exams'} available`,
        latestScoreLabel: null,
        subtitle: room?.description || `Open now: ${openQuizzes[0].title}`,
      };
    }

    if (attempts.length > 0) {
      const sortedAttempts = [...attempts].sort((a, b) => {
        const ta = a.submittedAt ? new Date(a.submittedAt).getTime() : 0;
        const tb = b.submittedAt ? new Date(b.submittedAt).getTime() : 0;
        return tb - ta;
      });
      const latest = sortedAttempts[0];
      const pct =
        Number(latest.totalQuestions || 0) > 0
          ? Math.round((Number(latest.score || 0) / Number(latest.totalQuestions)) * 100)
          : 0;
      const pendingManual = Number(latest.pendingManualGradeCount || 0) > 0;
      const scoreLabel = pendingManual
        ? 'Submitted · Grading open-ended'
        : `Latest score · ${pct}%`;

      return {
        status: ROOM_STATUS.COMPLETED,
        activeExamCount: 0,
        nextExamLabel: scoreLabel,
        latestScoreLabel: scoreLabel,
        subtitle:
          room?.description ||
          `Completed ${attempts.length} ${attempts.length === 1 ? 'exam' : 'exams'} in this room.`,
      };
    }

    return {
      status: ROOM_STATUS.UPCOMING,
      activeExamCount: 0,
      nextExamLabel: 'No active exams',
      latestScoreLabel: null,
      subtitle:
        room?.description ||
        'Review uploaded study materials while waiting for an exam.',
    };
  }

  if (typeof room?.publishedQuizCount === 'number') {
    const publishedCount = Number(room.publishedQuizCount || 0);
    const attemptCount = Number(room.myAttemptCount || 0);
    const openCount = Math.max(0, publishedCount - attemptCount);

    if (openCount > 0) {
      return {
        status: ROOM_STATUS.LIVE_EXAM,
        activeExamCount: openCount,
        nextExamLabel: `${openCount} ${openCount === 1 ? 'exam' : 'exams'} available`,
        latestScoreLabel: null,
        subtitle:
          room?.description ||
          `${openCount} published ${openCount === 1 ? 'exam is' : 'exams are'} ready to take.`,
      };
    }

    if (attemptCount > 0) {
      return {
        status: ROOM_STATUS.COMPLETED,
        activeExamCount: 0,
        nextExamLabel: `${attemptCount} ${attemptCount === 1 ? 'attempt' : 'attempts'} submitted`,
        latestScoreLabel: null,
        subtitle:
          room?.description ||
          `Completed ${attemptCount} ${attemptCount === 1 ? 'exam' : 'exams'} in this room.`,
      };
    }

    return {
      status: ROOM_STATUS.UPCOMING,
      activeExamCount: 0,
      nextExamLabel: 'No active exams',
      latestScoreLabel: null,
      subtitle:
        room?.description ||
        'Review uploaded study materials while waiting for an exam.',
    };
  }

  return {
    status: ROOM_STATUS.UPCOMING,
    activeExamCount: 0,
    nextExamLabel: 'Joined room',
    latestScoreLabel: null,
    subtitle:
      room?.description || 'Open workspace to view exams and study materials.',
  };
}

export function toggleRoomArchive(archivedIds = [], roomId) {
  const current = Array.isArray(archivedIds) ? archivedIds : [];
  if (current.includes(roomId)) {
    return current.filter((id) => id !== roomId);
  }
  return [...current, roomId];
}

export function extractJoinCode(codeOrLink) {
  const raw = String(codeOrLink || '').trim();
  if (!raw) return '';

  const queryCodeMatch = raw.match(/[?&]code=([^&#]+)/i);
  if (queryCodeMatch?.[1]) {
    try {
      return decodeURIComponent(queryCodeMatch[1]).replace(/\s+/g, '').toUpperCase();
    } catch {
      return queryCodeMatch[1].replace(/\s+/g, '').toUpperCase();
    }
  }

  const joinPathMatch = raw.match(/\/join\/([^/?#]+)/i);
  if (joinPathMatch?.[1]) {
    try {
      return decodeURIComponent(joinPathMatch[1]).replace(/\s+/g, '').toUpperCase();
    } catch {
      return joinPathMatch[1].replace(/\s+/g, '').toUpperCase();
    }
  }

  if (/^https?:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw);
      const paramCode = parsed.searchParams.get('code');
      if (paramCode) {
        return paramCode.replace(/\s+/g, '').toUpperCase();
      }
      const segments = parsed.pathname.split('/').filter(Boolean);
      const last = segments[segments.length - 1] || '';
      if (last && last.toLowerCase() !== 'join' && last.toLowerCase() !== 'rooms') {
        return decodeURIComponent(last).replace(/\s+/g, '').toUpperCase();
      }
    } catch {
      // Fall through to raw normalization
    }
  }

  return raw.replace(/\s+/g, '').toUpperCase();
}

export async function previewRoomInvitation(codeOrLink) {
  const joinCode = extractJoinCode(codeOrLink);
  if (!joinCode) {
    throw new ApiError('Enter a room code or paste an invitation link.', {
      status: 400,
      fieldErrors: { joinCode: 'Enter a room code or invitation link.' },
    });
  }

  if (INVALID_CODES.has(joinCode)) {
    throw new ApiError('This invitation link is invalid or has expired.', {
      status: 404,
    });
  }

  if (joinCode.length > 12) {
    throw new ApiError('Join code must not exceed 12 characters.', {
      status: 400,
      fieldErrors: { joinCode: 'Join code must not exceed 12 characters.' },
    });
  }

  return {
    matched: false,
    joinCode,
    preview: null,
  };
}

export async function getProctorInvitation(token) {
  const normalizedToken = String(token || '').trim();
  if (
    !normalizedToken ||
    normalizedToken.toLowerCase() === 'expired' ||
    normalizedToken.toLowerCase() === 'invalid'
  ) {
    throw new ApiError('This proctor invitation is invalid or has expired.', {
      status: 404,
    });
  }

  const invite = PROCTOR_INVITE_TOKENS[normalizedToken];
  if (!invite) {
    throw new ApiError('This proctor invitation is invalid or has expired.', {
      status: 404,
    });
  }

  return { ...invite };
}

export async function acceptProctorInvitation(token, userEmail) {
  const invite = await getProctorInvitation(token);
  const normalizedUserEmail = String(userEmail || '').trim().toLowerCase();

  if (
    invite.restrictedEmail &&
    normalizedUserEmail !== invite.restrictedEmail.toLowerCase()
  ) {
    throw new ApiError(
      `This invitation is restricted to ${invite.restrictedEmail}. Sign in with that account to accept.`,
      { status: 403 }
    );
  }

  return {
    ok: true,
    roomId: invite.roomId,
    roomTitle: invite.roomTitle,
    role: 'PROCTOR',
    message: `Accepted proctor invitation for "${invite.roomTitle}".`,
  };
}

export const roomsMock = {
  ROOM_STATUS,
  ROOM_VISIBILITY_OPTIONS,
  CREATE_ROOM_DEFAULTS,
  getRoomMetadata,
  toggleRoomArchive,
  extractJoinCode,
  previewRoomInvitation,
  getProctorInvitation,
  acceptProctorInvitation,
};
