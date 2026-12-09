import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import AuthLayout from '@/app/layouts/AuthLayout';
import FormField from '@/components/ui/FormField';
import ToastNotification from '@/components/ui/ToastNotification';
import { toApiError } from '@/lib/httpClient';
import { authApi } from '../api/authApi';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function maskEmailAddress(email) {
  const [local, domain] = String(email || '').trim().split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [errorKey, setErrorKey] = useState(0);
  const [toastDismissed, setToastDismissed] = useState(false);
  const [sentState, setSentState] = useState(null);
  const [statusToast, setStatusToast] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const dismissToast = useCallback(() => setToastDismissed(true), []);

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    setToastDismissed(false);

    const trimmed = email.trim();
    if (!trimmed || !EMAIL_PATTERN.test(trimmed)) {
      setError({
        message: 'Please enter a valid email address.',
        fieldErrors: { email: 'Enter a valid email address.' },
      });
      setErrorKey((k) => k + 1);
      return;
    }

    setSubmitting(true);
    try {
      await authApi.requestPasswordReset(trimmed);
      const masked = maskEmailAddress(trimmed);
      setSentState({
        email: trimmed,
        maskedEmail: masked,
      });
      setStatusToast(`If an account exists for ${masked}, a password reset link has been sent.`);
    } catch (requestError) {
      setError(toApiError(requestError));
      setErrorKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!sentState?.email) return;
    setSubmitting(true);
    setError(null);
    setToastDismissed(false);
    try {
      await authApi.requestPasswordReset(sentState.email);
      setStatusToast(`Reset link resent to ${sentState.maskedEmail}.`);
    } catch (requestError) {
      setError(toApiError(requestError));
      setErrorKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const notifications =
    error?.message && !toastDismissed
      ? [{ id: `forgot-error-${errorKey}`, type: 'error', message: error.message, onDismiss: dismissToast }]
      : [];

  return (
    <AuthLayout variant="centered">
      <ToastNotification notifications={notifications} />
      <div className="rounded-[16px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)] sm:p-[32px]">
        {sentState ? (
          <div className="space-y-4">
            <span className="inline-block rounded-[8px] bg-[#ecfdf5] px-2.5 py-1.5 text-[12px] font-semibold tracking-wider text-[#0f766e] uppercase">
              EMAIL SENT
            </span>
            <div>
              <h1 className="text-[28px] leading-[1.3] font-bold tracking-tight text-[#142543] sm:text-[32px]">
                Check your inbox.
              </h1>
              <p className="mt-1.5 text-[14px] leading-[1.45] text-[#64748b]">
                If an account exists for{' '}
                <strong className="font-semibold text-[#142543]">{sentState.maskedEmail}</strong>,
                we&apos;ve sent a password reset link.
              </p>
            </div>

            <div className="rounded-[12px] border border-[#e2e8f0] bg-[#eff6ff] p-4 text-[14px] font-medium text-[#1e3a8a]">
              Your link expires in 30 minutes.
            </div>

            {statusToast ? (
              <div
                role="status"
                className="rounded-[12px] border border-[#0d9488]/30 bg-[#ecfdf5] px-4 py-3 text-[14px] text-[#0f766e]"
              >
                {statusToast}
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="rounded-[12px] border border-[#ef4444]/30 bg-[#fff1f2] px-4 py-3 text-[14px] text-[#b91c1c]"
              >
                {error.message}
              </div>
            ) : null}

            <p className="text-[14px] text-[#64748b]">Can&apos;t find it? Check spam or try again.</p>

            <button
              type="button"
              onClick={handleResend}
              disabled={submitting}
              className="w-full cursor-pointer rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-3 text-[14px] font-medium text-[#2563eb] transition hover:bg-[#eff6ff] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {submitting ? 'Resending...' : 'Resend reset link'}
            </button>

            <div className="pt-1 text-center">
              <Link
                to="/login"
                className="text-[14px] font-medium text-[#2563eb] hover:underline"
              >
                Back to sign in →
              </Link>
            </div>
          </div>
        ) : (
          <div>
            <span className="inline-block rounded-[8px] bg-[#eff6ff] px-2.5 py-1.5 text-[12px] font-semibold tracking-wider text-[#2563eb] uppercase">
              PASSWORD HELP
            </span>
            <h1 className="mt-3 text-[28px] leading-[1.3] font-bold tracking-tight text-[#142543] sm:text-[32px]">
              Let&apos;s get you back in.
            </h1>
            <p className="mt-1.5 mb-6 text-[14px] leading-[1.45] text-[#64748b]">
              Enter the email linked to your account. We&apos;ll send instructions to reset your
              password.
            </p>

            <form onSubmit={submit} noValidate className="space-y-4">
              <FormField
                label="Email address"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                error={error?.fieldErrors?.email}
                required
              />

              <button
                type="submit"
                disabled={submitting}
                className="w-full cursor-pointer rounded-[12px] bg-[#2563eb] px-4 py-3 text-[14px] font-medium text-white transition hover:bg-[#1e3a8a] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {submitting ? 'Sending...' : 'Send reset link'}
              </button>
            </form>
          </div>
        )}

        <p className="mt-6 text-center text-[14px]">
          <Link to="/login" className="font-medium text-[#2563eb] hover:underline">
            ← Back to Sign In
          </Link>
        </p>

      </div>
    </AuthLayout>
  );
}
