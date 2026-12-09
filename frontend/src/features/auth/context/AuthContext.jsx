import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AuthContext } from './contextInstance';
import { queryClient } from '@/app/queryClient';
import {
  getAccessToken,
  setAccessToken,
  subscribeToAccessToken,
} from '@/lib/accessToken';
import { refreshAccessToken, toApiError } from '@/lib/httpClient';
import { authApi } from '../api/authApi';
import {
  clearDevelopmentDemoSession,
  getDevelopmentDemoSession,
  loginAsDevelopmentDemo,
} from '../utils/devAdminPreview';

let restoreSessionPromise;

function normalizeUser(raw) {
  if (!raw) return null;
  const fullName =
    raw.name || [raw.firstName, raw.lastName].filter(Boolean).join(' ').trim();
  return {
    ...raw,
    id: raw.id ?? raw.userId,
    name: fullName,
  };
}

function getSessionPayload(response) {
  const payload = response?.data ?? response;
  const nestedUser = payload?.user || payload?.profile || null;
  const flatUser =
    !nestedUser && (payload?.email || payload?.role)
      ? {
          id: payload.userId ?? payload.id,
          firstName: payload.firstName,
          lastName: payload.lastName,
          email: payload.email,
          role: payload.role,
        }
      : null;

  return {
    accessToken: payload?.accessToken || payload?.token,
    user: normalizeUser(nestedUser || flatUser),
  };
}

function requireValidUser(user, allowDevelopmentAdmin = false) {
  const normalized = normalizeUser(user);
  const role = normalized?.role?.toUpperCase();
  const allowedRoles = allowDevelopmentAdmin && import.meta.env.DEV
    ? ['USER', 'TEACHER', 'STUDENT', 'ADMIN']
    : ['USER', 'TEACHER', 'STUDENT'];
  if (!normalized || !allowedRoles.includes(role)) {
    throw new Error('The authentication response did not include a valid user role.');
  }
  return normalized;
}

function restoreSession() {
  const developmentSession = getDevelopmentDemoSession();
  if (developmentSession) {
    return Promise.resolve({
      user: requireValidUser(developmentSession.user, developmentSession.isDevelopmentPreview),
      accessToken: developmentSession.accessToken,
    });
  }

  if (!restoreSessionPromise) {
    restoreSessionPromise = refreshAccessToken()
      .then(async (payload) => {
        const session = getSessionPayload(payload);
        const user = requireValidUser(
          session.user || (await authApi.currentUser())
        );
        return { user, accessToken: getAccessToken() };
      })
      .finally(() => {
        restoreSessionPromise = null;
      });
  }
  return restoreSessionPromise;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [accessToken, setTokenState] = useState(getAccessToken());
  const [status, setStatus] = useState('loading');
  const [sessionError, setSessionError] = useState(null);

  useEffect(
    () =>
      subscribeToAccessToken((token) => {
        setTokenState(token);
        if (!token && user) {
          queryClient.clear();
          setUser(null);
          setStatus('anonymous');
        }
      }),
    [user]
  );

  useEffect(() => {
    let active = true;
    restoreSession()
      .then((session) => {
        if (!active) return;
        setUser(session.user);
        setStatus('authenticated');
      })
      .catch((error) => {
        if (!active) return;
        if (error.status === 401) {
          setUser(null);
          setStatus('anonymous');
        } else {
          setSessionError(toApiError(error));
          setStatus('error');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const developmentSession = loginAsDevelopmentDemo(credentials);
    const response = developmentSession ? null : await authApi.login(credentials);
    const session = developmentSession || getSessionPayload(response);
    const isDevelopmentPreview =
      import.meta.env.DEV && session.isDevelopmentPreview === true;
    if (!session.accessToken && !isDevelopmentPreview) {
      throw new Error('The sign-in response did not include an access token.');
    }
    setAccessToken(session.accessToken);
    let nextUser;
    try {
      nextUser = requireValidUser(
        session.user || (await authApi.currentUser()),
        isDevelopmentPreview
      );
    } catch (error) {
      setAccessToken(null);
      throw error;
    }
    queryClient.clear();
    setUser(nextUser);
    setSessionError(null);
    setStatus('authenticated');
    return nextUser;
  }, []);

  const register = useCallback(async (details) => {
    await authApi.register(details);
    return { email: details.email };
  }, []);

  const logout = useCallback(async () => {
    try {
      if (!getDevelopmentDemoSession()) {
        await authApi.logout();
      }
    } finally {
      clearDevelopmentDemoSession();
      setAccessToken(null);
      queryClient.clear();
      setUser(null);
      setSessionError(null);
      setStatus('anonymous');
    }
  }, []);

  const updateUser = useCallback((nextUser) => setUser(nextUser), []);

  const value = useMemo(
    () => ({
      user,
      accessToken,
      status,
      sessionError,
      isAuthenticated: status === 'authenticated' && Boolean(user),
      login,
      register,
      logout,
      updateUser,
    }),
    [
      user,
      accessToken,
      status,
      sessionError,
      login,
      register,
      logout,
      updateUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
