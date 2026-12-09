const SESSION_KEY = 'tarsiq.dev-demo-account';
let activeDemoUsername = null;

// Opt-in only: disabled by default when running against the live backend.
// Set VITE_ENABLE_DEV_ADMIN_PREVIEW=true in Vite dev mode to enable offline demo logins.
export const isDevelopmentDemoEnabled =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEV_ADMIN_PREVIEW === 'true';

const DEVELOPMENT_DEMO_ACCOUNTS = {
  teacher: {
    password: '123',
    user: {
      id: 'dev-teacher-preview',
      name: 'Teacher Demo',
      email: 'teacher@demo.local',
      role: 'TEACHER',
      isDevelopmentPreview: true,
    },
  },
  student: {
    password: '123',
    user: {
      id: 'dev-student-preview',
      name: 'Student Demo',
      email: 'student@demo.local',
      role: 'STUDENT',
      isDevelopmentPreview: true,
    },
  },
};

function getSessionStorage() {
  if (!isDevelopmentDemoEnabled || typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function getLocalStorage() {
  if (!isDevelopmentDemoEnabled || typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loginAsDevelopmentDemo(credentials) {
  if (!isDevelopmentDemoEnabled) return null;

  const username = String(credentials?.username ?? credentials?.email ?? '')
    .trim()
    .toLowerCase();
  const account = DEVELOPMENT_DEMO_ACCOUNTS[username];
  const password = String(credentials?.password ?? '');
  if (!account || password !== account.password) {
    return null;
  }

  activeDemoUsername = username;
  try {
    if (credentials?.rememberMe) {
      getLocalStorage()?.setItem(SESSION_KEY, username);
      getSessionStorage()?.removeItem(SESSION_KEY);
    } else {
      getLocalStorage()?.removeItem(SESSION_KEY);
      getSessionStorage()?.setItem(SESSION_KEY, username);
    }
  } catch {
    // The in-memory preview session still works when browser storage is unavailable.
  }
  return { user: account.user, accessToken: null, isDevelopmentPreview: true };
}

export function getDevelopmentDemoSession() {
  if (!isDevelopmentDemoEnabled) return null;

  try {
    activeDemoUsername ||=
      getLocalStorage()?.getItem(SESSION_KEY) ||
      getSessionStorage()?.getItem(SESSION_KEY) ||
      null;
  } catch {
    // Keep using the in-memory state for this page session.
  }
  const account = DEVELOPMENT_DEMO_ACCOUNTS[activeDemoUsername];
  if (!account) return null;

  return { user: account.user, accessToken: null, isDevelopmentPreview: true };
}

export function clearDevelopmentDemoSession() {
  activeDemoUsername = null;
  try {
    getLocalStorage()?.removeItem(SESSION_KEY);
    getSessionStorage()?.removeItem(SESSION_KEY);
  } catch {
    // Nothing else is required when browser storage is unavailable.
  }
}
