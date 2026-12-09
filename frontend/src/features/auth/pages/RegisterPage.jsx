import { useCallback, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '@/app/layouts/AuthLayout';
import FormField from '@/components/ui/FormField';
import ToastNotification from '@/components/ui/ToastNotification';
import { toApiError } from '@/lib/httpClient';
import { useAuth } from '../context/useAuth';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const initialValues = {
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  confirmPassword: '',
};

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState(initialValues);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [error, setError] = useState(null);
  const [errorKey, setErrorKey] = useState(0);
  const [toastDismissed, setToastDismissed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const dismissToast = useCallback(() => setToastDismissed(true), []);

  const update = (event) =>
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    setToastDismissed(false);

    const trimmedFirstName = values.firstName.trim();
    const trimmedLastName = values.lastName.trim();
    const trimmedEmail = values.email.trim();
    const passwordBytes = new TextEncoder().encode(values.password).length;

    const fieldErrors = {};
    if (!trimmedFirstName) {
      fieldErrors.firstName = 'First name is required.';
    }
    if (!trimmedLastName) {
      fieldErrors.lastName = 'Last name is required.';
    }
    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      fieldErrors.email = 'Enter a valid email address.';
    }
    if (values.password.length < 8) {
      fieldErrors.password = 'Password must be at least 8 characters.';
    } else if (passwordBytes > 72) {
      fieldErrors.password = 'Password must not exceed 72 UTF-8 bytes.';
    }
    if (values.password !== values.confirmPassword) {
      fieldErrors.confirmPassword = 'Your passwords do not match.';
    }
    if (!agreeTerms) {
      fieldErrors.agreeTerms = 'Please agree to the Terms and Privacy Policy to continue.';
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
      const result = await register({
        firstName: trimmedFirstName,
        lastName: trimmedLastName,
        email: trimmedEmail,
        password: values.password,
      });
      navigate('/verify-account', {
        replace: true,
        state: { email: result.email },
      });
    } catch (requestError) {
      setError(toApiError(requestError));
      setErrorKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const notifications =
    error?.message && !toastDismissed
      ? [{ id: `register-error-${errorKey}`, type: 'error', message: error.message, onDismiss: dismissToast }]
      : [];

  return (
    <AuthLayout
      variant="split"
      welcomeEyebrow="WARM WELCOME"
      welcomeTitle={'One account.\nEvery exam room.'}
      welcomeSubtitle={'Create or join a room.\nYour role stays in that room.'}
      welcomeBadge="FAST EXAMS. FAIR RESULTS."
    >
      <ToastNotification notifications={notifications} />
      <section
        aria-labelledby="register-heading"
        className="w-full rounded-[16px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)] sm:p-[32px]"
      >
        <p className="text-[12px] font-semibold tracking-[0.12em] text-[#0f766e] uppercase">
          LET&apos;S GET STARTED
        </p>
        <h1
          id="register-heading"
          className="mt-1 text-[28px] leading-[1.3] font-bold tracking-tight text-[#142543] sm:text-[32px]"
        >
          Your account. Any room.
        </h1>
        <p className="mt-1.5 mb-6 text-[14px] leading-[1.45] text-[#64748b]">
          Create one account. Your role is assigned inside each room.
        </p>

        <form onSubmit={submit} noValidate className="space-y-4">

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="First name"
              name="firstName"
              autoComplete="given-name"
              value={values.firstName}
              onChange={update}
              error={error?.fieldErrors?.firstName}
              required
            />
            <FormField
              label="Last name"
              name="lastName"
              autoComplete="family-name"
              value={values.lastName}
              onChange={update}
              error={error?.fieldErrors?.lastName}
              required
            />
          </div>

          <FormField
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            value={values.email}
            onChange={update}
            error={error?.fieldErrors?.email}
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
                autoComplete="new-password"
                value={values.password}
                onChange={update}
                required
                className={`w-full rounded-[12px] border bg-white py-2.5 pr-11 pl-3.5 text-[14px] leading-[1.45] text-[#142543] transition outline-none placeholder:text-[#64748b] focus:ring-2 ${
                  error?.fieldErrors?.password
                    ? 'border-[#ef4444] focus:border-[#ef4444] focus:ring-[#fff1f2]'
                    : 'border-[#e2e8f0] focus:border-[#2563eb] focus:ring-[#eff6ff]'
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

          <div className="w-full">
            <label
              htmlFor="confirmPassword"
              className="mb-1.5 block text-[12px] leading-[1.45] font-semibold text-[#64748b]"
            >
              Confirm password<span className="ml-0.5 text-[#ef4444]">*</span>
            </label>
            <div className="relative">
              <input
                id="confirmPassword"
                name="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={values.confirmPassword}
                onChange={update}
                required
                className={`w-full rounded-[12px] border bg-white py-2.5 pr-11 pl-3.5 text-[14px] leading-[1.45] text-[#142543] transition outline-none placeholder:text-[#64748b] focus:ring-2 ${
                  error?.fieldErrors?.confirmPassword
                    ? 'border-[#ef4444] focus:border-[#ef4444] focus:ring-[#fff1f2]'
                    : 'border-[#e2e8f0] focus:border-[#2563eb] focus:ring-[#eff6ff]'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={
                  showConfirmPassword ? 'Hide password confirmation' : 'Show password confirmation'
                }
                aria-pressed={showConfirmPassword}
                className="absolute inset-y-0 right-0 flex cursor-pointer items-center px-3 text-[#64748b] transition hover:text-[#142543]"
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {error?.fieldErrors?.confirmPassword ? (
              <p className="mt-1.5 text-[12px] leading-[1.45] font-semibold text-[#b91c1c]">
                {error.fieldErrors.confirmPassword}
              </p>
            ) : null}
          </div>

          <div>
            <label className="inline-flex cursor-pointer items-start gap-2.5 text-[12px] leading-[1.45] font-semibold text-[#64748b]">
              <input
                type="checkbox"
                name="agreeTerms"
                checked={agreeTerms}
                onChange={(event) => setAgreeTerms(event.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#e2e8f0] accent-[#2563eb]"
              />
              <span>I agree to the Terms and Privacy Policy.</span>
            </label>
            {error?.fieldErrors?.agreeTerms ? (
              <p className="mt-1.5 text-[12px] leading-[1.45] font-semibold text-[#b91c1c]">
                {error.fieldErrors.agreeTerms}
              </p>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full cursor-pointer rounded-[12px] bg-[#2563eb] px-4 py-3 text-[14px] font-medium text-white transition hover:bg-[#1e3a8a] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {submitting ? 'Creating account...' : 'Create account →'}
          </button>
        </form>

        <p className="mt-6 text-center text-[14px] text-[#64748b]">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#2563eb] hover:underline">
            Sign in
          </Link>
        </p>
      </section>
    </AuthLayout>
  );
}
