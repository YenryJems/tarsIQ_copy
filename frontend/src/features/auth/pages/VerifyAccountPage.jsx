import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import AuthLayout from '@/app/layouts/AuthLayout';
import { ToastNotice } from '@/components/ui/ToastNotification';
import { authApi } from '../api/authApi';
import { toApiError } from '@/lib/httpClient';

export default function VerifyAccountPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const token = searchParams.get('token');
  const email = location.state?.email || '';
  const [resending, setResending] = useState(false);
  const [resendStatus, setResendStatus] = useState('');
  const [resendError, setResendError] = useState(false);
  const [resendEmail, setResendEmail] = useState(email);
  const [verificationStatus, setVerificationStatus] = useState(
    token ? 'verifying' : location.state?.verified ? 'verified' : 'pending'
  );
  const [verificationError, setVerificationError] = useState('');
  const verificationStarted = useRef(false);

  useEffect(() => {
    if (!token || verificationStarted.current) return;
    verificationStarted.current = true;

    authApi.verifyEmail(token)
      .then(() => {
        setVerificationStatus('verified');
        setSearchParams({}, { replace: true });
      })
      .catch((error) => {
        setVerificationError(toApiError(error).message);
        setVerificationStatus('error');
      });
  }, [setSearchParams, token]);

  const handleResend = async () => {
    setResending(true);
    setResendStatus('');
    setResendError(false);
    try {
      await authApi.resendVerification(resendEmail);
      setResendStatus('If an unverified account uses that email, a verification link has been sent.');
    } catch (error) {
      setResendStatus(toApiError(error).message);
      setResendError(true);
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout
      variant="split"
      welcomeEyebrow="WARM WELCOME"
      welcomeTitle={'One account.\nEvery exam room.'}
      welcomeSubtitle="Your general account works across every room you create or join."
      welcomeBadge="FAST EXAMS. FAIR RESULTS."
    >
      <ToastNotice
        message={resendStatus}
        type={resendError ? 'error' : 'success'}
        triggerKey={`${resendError}-${resendStatus}`}
      />
      <section
        aria-labelledby="verify-heading"
        className="w-full rounded-[16px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)] sm:p-[32px]"
      >
        <p className="text-[12px] font-semibold tracking-[0.12em] text-[#0f766e] uppercase">
          VERIFY YOUR ACCOUNT
        </p>
        <h1
          id="verify-heading"
          className="mt-1 text-[28px] leading-[1.3] font-bold tracking-tight text-[#142543] sm:text-[32px]"
        >
          {verificationStatus === 'verified'
            ? 'Email verified.'
            : verificationStatus === 'verifying'
              ? 'Verifying your email...'
              : verificationStatus === 'error'
                ? 'Verification failed.'
                : 'Check your inbox.'}
        </h1>
        <p className="mt-2 text-[14px] leading-[1.45] text-[#64748b]">
          {verificationStatus === 'verified'
            ? 'Your account is ready. You can now sign in.'
            : verificationStatus === 'verifying'
              ? 'Please wait while we confirm your email address.'
              : verificationStatus === 'error'
                ? verificationError
                : (
                    <>
                      We sent a verification link to{' '}
                      <strong className="font-semibold text-[#142543]">
                        {email || 'your email address'}
                      </strong>
                      .
                    </>
                  )}
        </p>

        <div className="mt-5 space-y-1.5 rounded-[12px] border border-[#e2e8f0] bg-[#eff6ff] p-5">
          <h2 className="text-[16px] font-semibold text-[#142543]">No global role required.</h2>
          <p className="text-[14px] leading-[1.45] text-[#64748b]">
            You&apos;ll be a proctor in rooms you create and a test taker in rooms you join.
          </p>
        </div>

        <div className="mt-6 space-y-3">
          <Link
            to="/login"
            target="_self"
            state={{
              notice: verificationStatus === 'verified'
                ? 'Your email is verified. Sign in to open your workspace.'
                : 'Your account is ready. Sign in after verifying your email.',
            }}
            className="block w-full rounded-[12px] bg-[#2563eb] px-4 py-3 text-center text-[14px] font-medium text-white no-underline transition hover:bg-[#1e3a8a]"
          >
            {verificationStatus === 'verified' ? 'Continue to sign in →' : 'Go to sign in →'}
          </Link>

          {verificationStatus !== 'verified' ? (
            <>
              {!email ? (
                <label className="block text-[13px] font-medium text-[#142543]">
                  Email address
                  <input
                    type="email"
                    autoComplete="email"
                    value={resendEmail}
                    onChange={(event) => setResendEmail(event.target.value)}
                    className="mt-1.5 w-full rounded-[10px] border border-[#e2e8f0] px-3 py-2.5 text-[14px] text-[#142543]"
                  />
                </label>
              ) : null}
              <button
                type="button"
                onClick={handleResend}
                disabled={resending || !resendEmail.trim()}
                className="w-full cursor-pointer rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-3 text-[14px] font-medium text-[#2563eb] transition hover:bg-[#eff6ff] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {resending ? 'Resending...' : 'Resend verification email'}
              </button>
            </>
          ) : null}

          <Link
            to="/register"
            className="block w-full rounded-[12px] bg-[#f8fafc] px-4 py-3 text-center text-[14px] font-medium text-[#64748b] no-underline transition hover:text-[#142543]"
          >
            Use a different email
          </Link>
        </div>

        {verificationStatus !== 'verified' ? (
          <p className="mt-6 border-t border-[#e2e8f0] pt-4 text-[12px] leading-[1.45] font-semibold text-[#64748b]">
            The link expires in 24 hours. Check your spam folder if it doesn&apos;t arrive within a few
            minutes.
          </p>
        ) : null}
      </section>
    </AuthLayout>
  );
}
