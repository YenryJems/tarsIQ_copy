const STORAGE_PREFIX = 'tarsiq:exam-progress';

function buildKey(userId, quizId) {
  return `${STORAGE_PREFIX}:${userId ?? 'anon'}:${quizId}`;
}

export function readLocalExamProgress(userId, quizId) {
  if (!quizId || typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(buildKey(userId, quizId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function writeLocalExamProgress(userId, quizId, snapshot) {
  if (!quizId || typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(buildKey(userId, quizId), JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function clearLocalExamProgress(userId, quizId) {
  if (!quizId || typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(buildKey(userId, quizId));
  } catch {
    // Ignore storage errors
  }
}
