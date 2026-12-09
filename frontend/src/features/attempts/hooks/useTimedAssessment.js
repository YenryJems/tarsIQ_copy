import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toApiError } from '@/lib/httpClient';
import { useAuth } from '@/features/auth';
import { quizApi } from '@/features/quizzes';
import { attemptApi } from '../api/attemptApi';
import {
  clearLocalExamProgress,
  readLocalExamProgress,
  writeLocalExamProgress,
} from '../utils/examProgressStorage';

const SERVER_AUTOSAVE_INTERVAL_MS = 15_000;
const DEBOUNCE_SAVE_DELAY_MS = 2_000;

function parseTimestamp(iso) {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : 0;
}

function isFullscreenApiSupported() {
  return (
    typeof document !== 'undefined' &&
    (typeof document.documentElement?.requestFullscreen === 'function' ||
      typeof document.documentElement?.webkitRequestFullscreen === 'function')
  );
}

function isCurrentlyInFullscreen() {
  if (typeof document === 'undefined') return false;
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

export function useTimedAssessment({ roomId, quizId }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const examContainerRef = useRef(null);
  const autoSubmittedRef = useRef(false);
  const hydratedQuizIdRef = useRef(null);
  const activeQuestionIdRef = useRef(null);
  const lastTabSwitchAtRef = useRef(0);
  const timeSpentRef = useRef({});
  const tabSwitchesRef = useRef({});
  const fullscreenExitsRef = useRef({});
  const hasEnteredFullscreenRef = useRef(isCurrentlyInFullscreen());
  const latestStateRef = useRef({
    currentIndex: 0,
    remainingSeconds: null,
    selectedOptions: {},
    textAnswers: {},
    markedForReview: {},
  });
  const saveInFlightRef = useRef(false);

  const fullscreenSupported = isFullscreenApiSupported();
  const [isFullscreen, setIsFullscreen] = useState(() =>
    fullscreenSupported ? isCurrentlyInFullscreen() : true
  );
  const [hasUnlockedFullscreen, setHasUnlockedFullscreen] = useState(false);
  const requiresFullscreen = fullscreenSupported && !isFullscreen;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptions, setSelectedOptions] = useState({});
  const [textAnswers, setTextAnswers] = useState({});
  const [markedForReview, setMarkedForReview] = useState({});
  const [remainingSeconds, setRemainingSeconds] = useState(null);

  const [saveState, setSaveState] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'offline'
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [restoredNotice, setRestoredNotice] = useState(null);

  const [submittingExam, setSubmittingExam] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [submittedAttempt, setSubmittedAttempt] = useState(null);

  const [currentDefenseIndex, setCurrentDefenseIndex] = useState(0);
  const [reflectionText, setReflectionText] = useState('');
  const [defenseElapsedSec, setDefenseElapsedSec] = useState(0);
  const [defenseError, setDefenseError] = useState(null);
  const [submittingDefense, setSubmittingDefense] = useState(false);
  const [phase, setPhase] = useState('exam'); // 'exam' | 'micro-defense' | 'result'

  const {
    data: quiz,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['quiz-take', quizId],
    queryFn: () => quizApi.getQuizById(quizId),
    enabled: Boolean(quizId),
    retry: false,
  });

  const questions = useMemo(() => quiz?.questions || [], [quiz?.questions]);
  const currentQuestion = questions[currentIndex] || null;
  const resolvedRoomId = roomId || quiz?.roomId;
  const roomReturnPath = resolvedRoomId ? `/rooms/${resolvedRoomId}` : '/dashboard';

  // Keep latest state ref synced for interval/event auto-save without re-creating timers
  useEffect(() => {
    latestStateRef.current = {
      currentIndex,
      remainingSeconds,
      selectedOptions,
      textAnswers,
      markedForReview,
    };
  }, [currentIndex, remainingSeconds, selectedOptions, textAnswers, markedForReview]);

  useEffect(() => {
    activeQuestionIdRef.current = currentQuestion?.id ?? null;
  }, [currentQuestion?.id]);

  const buildProgressSnapshot = useCallback(() => {
    const state = latestStateRef.current;
    const answers = {};
    questions.forEach((q) => {
      const key = String(q.id);
      const qType = q.questionType || 'MULTIPLE_CHOICE';
      const selectedOption =
        qType === 'MULTIPLE_CHOICE' ? (state.selectedOptions[q.id] ?? null) : null;
      const answerText = qType !== 'MULTIPLE_CHOICE' ? (state.textAnswers[q.id] ?? null) : null;
      if (selectedOption !== null || (answerText !== null && answerText !== '')) {
        answers[key] = { selectedOption, answerText };
      }
    });

    const timeSpentSeconds = {};
    Object.entries(timeSpentRef.current).forEach(([k, v]) => {
      timeSpentSeconds[String(k)] = Math.max(0, Number(v || 0));
    });

    const tabSwitches = {};
    Object.entries(tabSwitchesRef.current).forEach(([k, v]) => {
      tabSwitches[String(k)] = Math.max(0, Number(v || 0));
    });

    const fullscreenExits = {};
    Object.entries(fullscreenExitsRef.current).forEach(([k, v]) => {
      fullscreenExits[String(k)] = Math.max(0, Number(v || 0));
    });

    const markedMap = {};
    Object.entries(state.markedForReview || {}).forEach(([k, v]) => {
      if (v) markedMap[String(k)] = true;
    });

    return {
      currentIndex: state.currentIndex,
      remainingSeconds:
        state.remainingSeconds !== null ? Math.max(0, Number(state.remainingSeconds)) : null,
      answers,
      timeSpentSeconds,
      tabSwitches,
      fullscreenExits,
      markedForReview: markedMap,
    };
  }, [questions]);

  const persistLocalSnapshot = useCallback(() => {
    if (!quiz?.id || phase !== 'exam') return;
    const snap = buildProgressSnapshot();
    writeLocalExamProgress(user?.id, quiz.id, {
      ...snap,
      updatedAt: new Date().toISOString(),
    });
  }, [quiz?.id, phase, buildProgressSnapshot, user?.id]);

  const syncProgressToServer = useCallback(async () => {
    if (!quiz?.id || phase !== 'exam' || submittingExam || saveInFlightRef.current) return;
    const snap = buildProgressSnapshot();
    const nowIso = new Date().toISOString();
    writeLocalExamProgress(user?.id, quiz.id, { ...snap, updatedAt: nowIso });

    saveInFlightRef.current = true;
    setSaveState('saving');
    try {
      const saved = await attemptApi.saveExamProgress(quiz.id, snap);
      setSaveState('saved');
      setLastSavedAt(saved?.updatedAt || nowIso);
    } catch {
      // Connection issue — local crash backup is already persisted and will retry automatically
      setSaveState('offline');
    } finally {
      saveInFlightRef.current = false;
    }
  }, [quiz?.id, phase, submittingExam, buildProgressSnapshot, user?.id]);

  // Hydrate saved progress once when quiz loads (merges server progress & local crash backup)
  useEffect(() => {
    if (!quiz?.id || hydratedQuizIdRef.current === quiz.id) return;
    hydratedQuizIdRef.current = quiz.id;

    let cancelled = false;
    const defaultTotalSec = (quiz.timeLimitMinutes ?? 15) * 60;

    async function hydrateProgress() {
      const localDraft = readLocalExamProgress(user?.id, quiz.id);
      let serverDraft = null;
      try {
        serverDraft = await attemptApi.getExamProgress(quiz.id);
      } catch {
        serverDraft = null;
      }

      if (cancelled) return;

      const localTs = parseTimestamp(localDraft?.updatedAt);
      const serverTs = parseTimestamp(serverDraft?.updatedAt);
      const primary = serverTs >= localTs ? (serverDraft || localDraft) : (localDraft || serverDraft);

      if (primary) {
        const nextSelected = {};
        const nextText = {};
        Object.entries(primary.answers || {}).forEach(([qKey, entry]) => {
          const numId = Number(qKey);
          const idKey = Number.isFinite(numId) ? numId : qKey;
          if (entry?.selectedOption) nextSelected[idKey] = entry.selectedOption;
          if (entry?.answerText) nextText[idKey] = entry.answerText;
        });

        const nextMarked = {};
        Object.entries(primary.markedForReview || {}).forEach(([qKey, val]) => {
          if (val) {
            const numId = Number(qKey);
            nextMarked[Number.isFinite(numId) ? numId : qKey] = true;
          }
        });

        const mergedTime = {};
        [serverDraft?.timeSpentSeconds, localDraft?.timeSpentSeconds].forEach((source) => {
          Object.entries(source || {}).forEach(([qKey, secs]) => {
            const numId = Number(qKey);
            const idKey = Number.isFinite(numId) ? numId : qKey;
            mergedTime[idKey] = Math.max(mergedTime[idKey] || 0, Math.max(0, Number(secs || 0)));
          });
        });
        timeSpentRef.current = mergedTime;

        if (localDraft?.tabSwitches) {
          const restoredTabs = {};
          Object.entries(localDraft.tabSwitches).forEach(([qKey, count]) => {
            const numId = Number(qKey);
            restoredTabs[Number.isFinite(numId) ? numId : qKey] = Math.max(0, Number(count || 0));
          });
          tabSwitchesRef.current = restoredTabs;
        }

        if (localDraft?.fullscreenExits) {
          const restoredFs = {};
          Object.entries(localDraft.fullscreenExits).forEach(([qKey, count]) => {
            const numId = Number(qKey);
            restoredFs[Number.isFinite(numId) ? numId : qKey] = Math.max(0, Number(count || 0));
          });
          fullscreenExitsRef.current = restoredFs;
        }

        const candidateRemainings = [serverDraft?.remainingSeconds, localDraft?.remainingSeconds]
          .filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0);
        const restoredRemaining =
          candidateRemainings.length > 0
            ? Math.min(defaultTotalSec, ...candidateRemainings)
            : defaultTotalSec;

        const maxIdx = Math.max(0, (quiz.questions?.length || 1) - 1);
        const restoredIdx = Math.min(Math.max(0, Number(primary.currentIndex || 0)), maxIdx);

        latestStateRef.current = {
          currentIndex: restoredIdx,
          remainingSeconds: restoredRemaining,
          selectedOptions: nextSelected,
          textAnswers: nextText,
          markedForReview: nextMarked,
        };

        setSelectedOptions(nextSelected);
        setTextAnswers(nextText);
        setMarkedForReview(nextMarked);
        setCurrentIndex(restoredIdx);
        setRemainingSeconds(restoredRemaining);
        setLastSavedAt(primary.updatedAt || null);
        setSaveState(serverDraft ? 'saved' : 'offline');

        const hasMeaningfulProgress =
          Object.keys(nextSelected).length > 0 ||
          Object.keys(nextText).length > 0 ||
          restoredRemaining < defaultTotalSec;
        if (hasMeaningfulProgress) {
          setRestoredNotice('Saved exam progress restored — you can pick up right where you left off.');
        }
      } else {
        setRemainingSeconds(defaultTotalSec);
      }
    }

    hydrateProgress();
    return () => {
      cancelled = true;
    };
  }, [quiz, user?.id]);

  // Anti-cheat DOM lock on exam container (keeps typing/cursor working in Identification & Essay inputs)
  useEffect(() => {
    const container = examContainerRef.current;
    if (!container || phase !== 'exam') return undefined;

    const preventLockEvent = (event) => {
      if (
        event.type === 'selectstart' &&
        (event.target?.tagName === 'INPUT' || event.target?.tagName === 'TEXTAREA')
      ) {
        return;
      }
      event.preventDefault();
    };

    const lockEvents = ['copy', 'cut', 'paste', 'contextmenu', 'selectstart'];
    lockEvents.forEach((type) => {
      container.addEventListener(type, preventLockEvent);
    });

    return () => {
      lockEvents.forEach((type) => {
        container.removeEventListener(type, preventLockEvent);
      });
    };
  }, [phase, isLoading]);

  // Focus / tab-switch telemetry + visibility flush during active exam
  useEffect(() => {
    if (phase !== 'exam' || !questions.length) return undefined;

    const recordTabSwitch = () => {
      // Do not penalize focus events before the student has entered the fullscreen exam gate.
      if (fullscreenSupported && !hasEnteredFullscreenRef.current) return;
      const now = Date.now();
      // Deduplicate paired visibilitychange + window.blur events from a single switch.
      if (now - lastTabSwitchAtRef.current < 500) return;
      lastTabSwitchAtRef.current = now;

      const qId = activeQuestionIdRef.current;
      if (!qId) return;
      tabSwitchesRef.current[qId] = (tabSwitchesRef.current[qId] || 0) + 1;
      persistLocalSnapshot();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        recordTabSwitch();
        syncProgressToServer();
      }
    };

    const handleWindowBlur = () => {
      recordTabSwitch();
    };

    const handleOnline = () => {
      syncProgressToServer();
    };

    const handleOffline = () => {
      persistLocalSnapshot();
      setSaveState('offline');
    };

    const handleBeforeUnload = () => {
      persistLocalSnapshot();
    };

    const handleFullscreenChange = () => {
      const nowFullscreen = isCurrentlyInFullscreen();
      setIsFullscreen(nowFullscreen);
      if (nowFullscreen) {
        hasEnteredFullscreenRef.current = true;
      } else if (hasEnteredFullscreenRef.current) {
        setHasUnlockedFullscreen(true);
        const qId = activeQuestionIdRef.current || questions[0]?.id;
        if (qId) {
          fullscreenExitsRef.current[qId] = (fullscreenExitsRef.current[qId] || 0) + 1;
        }
        persistLocalSnapshot();
        syncProgressToServer();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [phase, questions, fullscreenSupported, persistLocalSnapshot, syncProgressToServer]);

  // Gracefully exit fullscreen once the exam phase ends
  useEffect(() => {
    if (phase !== 'exam' && isCurrentlyInFullscreen()) {
      document.exitFullscreen?.().catch?.(() => {});
    }
  }, [phase]);

  const requestExamFullscreen = useCallback(async () => {
    if (!fullscreenSupported) {
      setIsFullscreen(true);
      return;
    }
    try {
      const el = document.documentElement;
      if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen();
      } else if (typeof el.webkitRequestFullscreen === 'function') {
        await el.webkitRequestFullscreen();
      }
      hasEnteredFullscreenRef.current = true;
      setIsFullscreen(true);
    } catch {
      // Browser blocked or rejected fullscreen; cover screen remains active until granted
    }
  }, [fullscreenSupported]);

  // Periodic server auto-save every 15s while exam is active
  const hasTimerReady = remainingSeconds !== null;
  useEffect(() => {
    if (phase !== 'exam' || !quiz?.id || !hasTimerReady) return undefined;
    const interval = setInterval(() => {
      syncProgressToServer();
    }, SERVER_AUTOSAVE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [phase, quiz?.id, hasTimerReady, syncProgressToServer]);

  // Debounced server auto-save (~2s) after answer or navigation changes + immediate local backup
  useEffect(() => {
    if (phase !== 'exam' || !quiz?.id || !hasTimerReady) return undefined;
    persistLocalSnapshot();
    const timeout = setTimeout(() => {
      syncProgressToServer();
    }, DEBOUNCE_SAVE_DELAY_MS);
    return () => clearTimeout(timeout);
  }, [
    phase,
    quiz?.id,
    hasTimerReady,
    currentIndex,
    selectedOptions,
    textAnswers,
    markedForReview,
    persistLocalSnapshot,
    syncProgressToServer,
  ]);

  const buildAnswerPayload = useCallback(() => {
    return questions.map((q) => {
      const qType = q.questionType || 'MULTIPLE_CHOICE';
      return {
        questionId: q.id,
        selectedOption: qType === 'MULTIPLE_CHOICE' ? (selectedOptions[q.id] ?? null) : null,
        answerText: qType !== 'MULTIPLE_CHOICE' ? (textAnswers[q.id] ?? null) : null,
        timeSpentSeconds: Math.max(0, Number(timeSpentRef.current[q.id] || 0)),
        tabSwitches: Math.max(0, Number(tabSwitchesRef.current[q.id] || 0)),
        fullscreenExits: Math.max(0, Number(fullscreenExitsRef.current[q.id] || 0)),
      };
    });
  }, [questions, selectedOptions, textAnswers]);

  const handleSubmitExam = useCallback(async () => {
    if (!quiz || submittingExam) return;
    setSubmittingExam(true);
    setSubmitError(null);

    const answersPayload = buildAnswerPayload();

    try {
      const result = await attemptApi.submitAttempt(quiz.id, { answers: answersPayload });

      clearLocalExamProgress(user?.id, quiz.id);
      setSubmittedAttempt(result);
      if (resolvedRoomId) {
        queryClient.invalidateQueries({ queryKey: ['room-attempts', String(resolvedRoomId)] });
        queryClient.invalidateQueries({ queryKey: ['room-attempts', resolvedRoomId] });
      }

      const defenses = result?.microDefenses || [];
      if (defenses.length > 0) {
        setCurrentDefenseIndex(0);
        setReflectionText('');
        setDefenseElapsedSec(0);
        setDefenseError(null);
        setPhase('micro-defense');
      } else {
        setPhase('result');
      }
    } catch (err) {
      persistLocalSnapshot();
      setSubmitError(toApiError(err));
    } finally {
      setSubmittingExam(false);
    }
  }, [
    quiz,
    submittingExam,
    buildAnswerPayload,
    user?.id,
    resolvedRoomId,
    queryClient,
    persistLocalSnapshot,
  ]);

  // 1-second exam countdown + per-question timeSpentSeconds tick + 5s local crash checkpoint
  useEffect(() => {
    if (phase !== 'exam' || !quiz || !hasTimerReady || requiresFullscreen) return undefined;

    let tickCount = 0;
    const timer = setInterval(() => {
      const qId = activeQuestionIdRef.current;
      if (qId) {
        timeSpentRef.current[qId] = (timeSpentRef.current[qId] || 0) + 1;
      }

      tickCount += 1;
      setRemainingSeconds((prev) => {
        if (prev === null) return prev;
        if (prev <= 1) return 0;
        return prev - 1;
      });

      if (tickCount % 5 === 0) {
        persistLocalSnapshot();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [phase, quiz, hasTimerReady, requiresFullscreen, persistLocalSnapshot]);

  // Auto-submit once when countdown hits 0
  useEffect(() => {
    if (
      phase === 'exam' &&
      !requiresFullscreen &&
      remainingSeconds === 0 &&
      quiz &&
      !autoSubmittedRef.current
    ) {
      autoSubmittedRef.current = true;
      handleSubmitExam();
    }
  }, [phase, requiresFullscreen, remainingSeconds, quiz, handleSubmitExam]);

  // Concept Reflection elapsed timer
  useEffect(() => {
    if (phase !== 'micro-defense') return undefined;
    const timer = setInterval(() => {
      setDefenseElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, currentDefenseIndex]);

  const handleSelectOption = (questionId, optionKey) => {
    setSelectedOptions((prev) => ({ ...prev, [questionId]: optionKey }));
  };

  const handleTextAnswerChange = (questionId, value) => {
    setTextAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  const handleToggleMarkReview = (questionId) => {
    setMarkedForReview((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  };

  const handleReflectionChange = (value) => {
    setReflectionText(value);
    if (defenseError) setDefenseError(null);
  };

  const handleSubmitMicroDefense = async (event) => {
    event?.preventDefault();
    if (!submittedAttempt || submittingDefense) return;

    const defenses = submittedAttempt.microDefenses || [];
    const currentDefense = defenses[currentDefenseIndex];
    if (!currentDefense) {
      setPhase('result');
      return;
    }

    const trimmed = String(reflectionText || '').trim();
    if (!trimmed) {
      setDefenseError('Please enter your reflection before submitting.');
      return;
    }
    if (trimmed.length > 5000) {
      setDefenseError('Reflection must be at most 5000 characters.');
      return;
    }

    setDefenseError(null);
    setSubmittingDefense(true);
    const timeTakenSeconds = Math.max(1, defenseElapsedSec);

    try {
      const updatedAttempt = await attemptApi.submitMicroDefense(
        submittedAttempt.id,
        currentDefense.id,
        {
          reflection: trimmed,
          timeTakenSeconds,
        }
      );

      setSubmittedAttempt(updatedAttempt);

      if (currentDefenseIndex + 1 < defenses.length) {
        setCurrentDefenseIndex((idx) => idx + 1);
        setReflectionText('');
        setDefenseElapsedSec(0);
      } else {
        setPhase('result');
      }
    } catch (err) {
      setDefenseError(toApiError(err).message);
    } finally {
      setSubmittingDefense(false);
    }
  };

  return {
    quiz,
    isLoading,
    isError,
    error,
    refetch,
    questions,
    currentQuestion,
    currentIndex,
    setCurrentIndex,
    selectedOptions,
    textAnswers,
    markedForReview,
    remainingSeconds,
    saveState,
    lastSavedAt,
    restoredNotice,
    dismissRestoredNotice: () => setRestoredNotice(null),
    syncProgressToServer,
    requiresFullscreen,
    hasUnlockedFullscreen,
    requestExamFullscreen,
    submittingExam,
    submitError,
    submittedAttempt,
    currentDefenseIndex,
    reflectionText,
    defenseError,
    submittingDefense,
    phase,
    roomReturnPath,
    examContainerRef,
    handleSelectOption,
    handleTextAnswerChange,
    handleToggleMarkReview,
    handleSubmitExam,
    handleReflectionChange,
    handleSubmitMicroDefense,
  };
}
