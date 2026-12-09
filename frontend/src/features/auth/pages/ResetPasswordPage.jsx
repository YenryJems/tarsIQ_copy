import { useCallback, useState } from 'react';
import { Check } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthLayout from '@/app/layouts/AuthLayout';
import TarsiMascot from '@/components/brand/TarsiMascot';
import FormField from '@/components/ui/FormField';
import ToastNotification, { ToastNotice } from '@/components/ui/ToastNotification';
import { toApiError } from '@/lib/httpClient';
import { authApi } from '../api/authApi';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') || '').trim();
  const [values, setValues] = useState({ password: '', confirmPassword: '' });
  const [error, setError] = useState(null);
  const [errorKey, setErrorKey] = useState(0);
  const [toastDismissed, setToastDismissed] = useState(false);
  const [doneMessage, setDoneMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const dismissToast = useCallback(() => setToastDismissed(true), []);

  const hasMinLength = values.password.length >= 8;
  const hasNumber = /\d/.test(values.password);

  const update = (event) =>
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    setToastDismissed(false);

    if (!token) {
      setError({ message: 'A valid reset token is required before updating your password.' });
      setErrorKey((k) => k + 1);
      return;
    }

    const passwordBytes = new TextEncoder().encode(values.password).length;
    const fieldErrors = {};

    if (!hasMinLength) {
      fieldErrors.password = 'Password must be at least 8 characters.';
    } else if (passwordBytes > 72) {
      fieldErrors.password = 'Password must not exceed 72 UTF-8 bytes.';
    }
    if (values.password !== values.confirmPassword) {
      fieldErrors.confirmPassword = 'Your passwords do not match.';
    }

    if (Object.keys(fieldErrors).length > 0) {
      setError({
        message: 'Please review the highlighted fields before continuing.',
        fieldErrors,
      });
      setErrorKey((k) => k + 1);
      return;
    }

    setSubmitting(true);
    try {
      await authApi.resetPassword(token, values.password);
      setDoneMessage('Your password has been updated. You can now sign in.');
    } catch (requestError) {
      setError(toApiError(requestError));
      setErrorKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const notifications =
    error?.message && !toastDismissed
      ? [{ id: `reset-error-${errorKey}`, type: 'error', message: error.message, onDismiss: dismissToast }]
      : [];

  return (
    <AuthLayout variant="centered">
      <ToastNotification notifications={notifications} />
      <ToastNotice message={doneMessage} type="success" triggerKey={doneMessage} />
      <div className="rounded-[16px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)] sm:p-[32px]">
        {doneMessage ? (
          <div className="flex flex-col items-center space-y-4 text-center">
            <TarsiMascot size={120} animate />

            <span className="inline-block rounded-[8px] bg-[#ecfdf5] px-2.5 py-1.5 text-[12px] font-semibold tracking-wider text-[#0f766e] uppercase">
              ALL SET
            </span>

            <div>
              <h1 className="text-[28px] leading-[1.3] font-bold tracking-tight text-[#142543] sm:text-[32px]">
                A fresh start awaits.
              </h1>
              <p className="mt-1.5 text-[14px] leading-[1.45] text-[#64748b]">
                Your password has been updated. Sign in with your new password.
              </p>
            </div>

            <Link
              to="/login"
              state={{ notice: 'Your password has been updated. Sign in with your new password.' }}
              className="block w-full rounded-[12px] bg-[#2563eb] px-4 py-3 text-center text-[14px] font-medium text-white no-underline transition hover:bg-[#1e3a8a]"
            >
              Sign in
            </Link>

            <p className="w-full border-t border-[#e2e8f0] pt-4 text-[12px] leading-[1.45] font-semibold text-[#64748b]">
              Protected by thoughtful design. Your data stays yours.
            </p>
          </div>
        ) : (
          <div>
            <span className="inline-block rounded-[8px] bg-[#eff6ff] px-2.5 py-1.5 text-[12px] font-semibold tracking-wider text-[#2563eb] uppercase">
              A FRESH START
            </span>
            <h1 className="mt-3 text-[28px] leading-[1.3] font-bold tracking-tight text-[#142543] sm:text-[32px]">
              Choose a new password.
            </h1>
            <p className="mt-1.5 mb-6 text-[14px] leading-[1.45] text-[#64748b]">
              Make it unique, memorable, and just for you.
            </p>

            {!token ? (
              <div
                role="alert"
                className="mb-4 rounded-[12px] border border-[#f59e0b]/40 bg-[#fffbeb] px-4 py-3 text-[14px] text-[#1e3a8a]"
              >
                <p>This reset link is missing its token. Request a new link.</p>
                <Link
                  to="/forgot-password"
                  className="mt-1 inline-block font-semibold text-[#2563eb] hover:underline"
                >
                  Request a new reset link →
                </Link>
              </div>
            ) : null}

            <form onSubmit={submit} noValidate className="space-y-4">
              <FormField
                label="New password"
                name="password"
                type="password"
                autoComplete="new-password"
                value={values.password}
                onChange={update}
                error={error?.fieldErrors?.password}
                required
              />

              <FormField
                label="Confirm new password"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                value={values.confirmPassword}
                onChange={update}
                error={error?.fieldErrors?.confirmPassword}
                required
              />

              <ul
                aria-label="Password requirements"
                className="space-y-1.5 rounded-[12px] border border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 text-[12px] font-semibold"
              >
                <li
                  className={`flex items-center gap-2 ${
                    hasMinLength ? 'text-[#0f766e]' : 'text-[#64748b]'
                  }`}
                >
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>At least 8 characters</span>
                </li>
                <li
                  className={`flex items-center gap-2 ${
                    hasNumber ? 'text-[#0f766e]' : 'text-[#64748b]'
                  }`}
                >
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Includes a number</span>
                </li>
              </ul>

              <button
                type="submit"
                disabled={submitting || !token}
                className="w-full cursor-pointer rounded-[12px] bg-[#2563eb] px-4 py-3 text-[14px] font-medium text-white transition hover:bg-[#1e3a8a] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {submitting ? 'Updating...' : 'Update password'}
              </button>
            </form>

            <p className="mt-6 text-center text-[14px]">
              <Link to="/login" className="font-medium text-[#2563eb] hover:underline">
                ← Back to Sign In
              </Link>
            </p>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}
