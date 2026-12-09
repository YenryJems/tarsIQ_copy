import { useCallback, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import FormField from '@/components/ui/FormField';
import ToastNotification from '@/components/ui/ToastNotification';
import { toApiError } from '@/lib/httpClient';
import { useAuth } from '../context/useAuth';
import { isDevelopmentDemoEnabled } from '../utils/devAdminPreview';
import { getWorkspacePath } from '../utils/roleAccess';

export default function LoginForm({ embedded = false }) {
  const { login, sessionError } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [values, setValues] = useState({ email: '', password: '' });
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [errorKey, setErrorKey] = useState(0);
  const [dismissedIds, setDismissedIds] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const dismissNotification = useCallback((id) => {
    setDismissedIds((current) => ({ ...current, [id]: true }));
  }, []);

  const update = (event) => {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setError((current) => {
      if (!current) return null;
      if (current.isCredentialError) return null;
      if (current.fieldErrors?.[name]) {
        const nextFieldErrors = { ...current.fieldErrors };
        delete nextFieldErrors[name];
        return Object.keys(nextFieldErrors).length > 0
          ? { ...current, fieldErrors: nextFieldErrors }
          : null;
      }
      return current;
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    setError(null);

    const fieldErrors = {};
    if (!values.email.trim()) {
      fieldErrors.email = isDevelopmentDemoEnabled
        ? 'Email or username is required.'
        : 'Email is required.';
    }
    if (!values.password) {
      fieldErrors.password = 'Password is required.';
    }
    if (Object.keys(fieldErrors).length > 0) {
      setError({
        message: 'Enter your email and password to sign in.',
        fieldErrors,
      });
      setErrorKey((k) => k + 1);
      return;
    }

    setSubmitting(true);
    try {
      const user = await login({ ...values, rememberMe });
      const from = location.state?.from;
      const redirectTo = from?.pathname
        ? `${from.pathname}${from.search || ''}${from.hash || ''}`
        : getWorkspacePath(user);
      navigate(redirectTo, { replace: true });
    } catch (requestError) {
      const normalized = toApiError(requestError);
      const isEmailVerificationError = /verify your email|email.*not.*verified|unverified/i.test(
        normalized.message || ''
      );
      const isCredentialError =
        !isEmailVerificationError &&
        (normalized.status === 401 ||
          /invalid|bad credentials|incorrect|unauthorized/i.test(normalized.message || ''));
      setError({
        ...normalized,
        isCredentialError,
        title: isEmailVerificationError
          ? 'Email verification required'
          : isCredentialError
            ? 'Invalid email or password'
            : undefined,
        message: isCredentialError
          ? 'Please check your email and password and try again.'
          : normalized.message,
      });
      setErrorKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const notifications = [];
  if (location.state?.notice && !dismissedIds.notice) {
    notifications.push({
      id: 'notice',
      type: 'success',
      message: location.state.notice,
      onDismiss: dismissNotification,
    });
  }
  if (location.state?.logoutError && !dismissedIds.logoutError) {
    notifications.push({
      id: 'logoutError',
      type: 'warning',
      message: 'Your session ended locally, but the server could not confirm sign out.',
      onDismiss: dismissNotification,
    });
  }
  if ((sessionError || location.state?.sessionError) && !dismissedIds.sessionError) {
    notifications.push({
      id: 'sessionError',
      type: 'warning',
      message: "We couldn't restore your previous session. You can still sign in below.",
      onDismiss: dismissNotification,
    });
  }
  if (error?.message && !dismissedIds[`error-${errorKey}`]) {
    notifications.push({
      id: `error-${errorKey}`,
      type: 'error',
      title: error.title,
      message: error.message,
      onDismiss: dismissNotification,
    });
  }

  const emailInvalid = Boolean(error?.fieldErrors?.email || error?.isCredentialError);
  const passwordInvalid = Boolean(error?.fieldErrors?.password || error?.isCredentialError);

  return (
    <div
      className={`w-full rounded-[16px] border border-[#e2e8f0] bg-white p-6 sm:p-[32px] ${
        embedded
          ? 'shadow-[0_28px_70px_rgba(22,42,91,0.14)]'
          : 'shadow-[var(--shadow-soft-card)]'
      }`}
    >
      <p className="text-[12px] font-semibold tracking-[0.12em] text-[#0f766e] uppercase">
        {embedded ? 'YOUR LEARNING SPACE' : 'WELCOME BACK'}
      </p>
      <h2
        className={`mt-1 leading-[1.35] tracking-tight text-[#142543] ${
          embedded ? 'text-[24px] font-semibold' : 'text-[28px] font-bold sm:text-[32px]'
        }`}
      >
        Good to see you again.
      </h2>
      <p className="mt-1 mb-6 text-[14px] leading-[1.45] text-[#64748b]">
        {embedded
          ? 'Sign in to open rooms you proctor or joined.'
          : 'Pick up where your curiosity left off.'}
      </p>

      <ToastNotification notifications={notifications} />

      <form onSubmit={submit} noValidate className="space-y-4">

        <FormField
          label={isDevelopmentDemoEnabled ? 'Email or username' : 'Email'}
          name="email"
          type={isDevelopmentDemoEnabled ? 'text' : 'email'}
          autoComplete="username"
          value={values.email}
          onChange={update}
          error={error?.fieldErrors?.email}
          invalid={emailInvalid}
          required
        />

        <div className="w-full">
          <label
            htmlFor="password"
            className="mb-1.5 block text-[12px] leading-[1.45] font-semibold text-[#64748b]"
          >
            Password<span className="ml-0.5 text-[#ef4444]">*</span>
          </label>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={values.password}
              onChange={update}
              aria-invalid={passwordInvalid || undefined}
              required
              className={`w-full rounded-[12px] border py-2.5 pr-11 pl-3.5 text-[14px] leading-[1.45] text-[#142543] transition outline-none placeholder:text-[#64748b] focus:ring-2 ${
                passwordInvalid
                  ? 'border-[#ef4444] bg-[#fff1f2]/40 focus:border-[#ef4444] focus:ring-[#fff1f2]'
                  : 'border-[#e2e8f0] bg-white focus:border-[#2563eb] focus:ring-[#eff6ff]'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-0 flex cursor-pointer items-center px-3 text-[#64748b] transition hover:text-[#142543]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {error?.fieldErrors?.password ? (
            <p className="mt-1.5 text-[12px] leading-[1.45] font-semibold text-[#b91c1c]">
              {error.fieldErrors.password}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[14px] text-[#64748b]">
            <input
              type="checkbox"
              name="rememberMe"
              checked={rememberMe}
              onChange={(event) => setRememberMe(event.target.checked)}
              className="h-4 w-4 rounded border-[#e2e8f0] text-[#2563eb] accent-[#2563eb]"
            />
            <span>Remember me</span>
          </label>
          <Link
            to="/forgot-password"
            className="text-[14px] font-medium text-[#2563eb] hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full cursor-pointer rounded-[12px] bg-[#2563eb] px-4 py-3 text-[14px] font-medium text-white transition hover:bg-[#1e3a8a] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {submitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>

      <p className="mt-6 text-center text-[14px] text-[#64748b]">
        New to tarsIQ?{' '}
        <Link to="/register" className="font-semibold text-[#2563eb] hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
