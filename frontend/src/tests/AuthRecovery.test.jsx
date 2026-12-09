import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AuthLayout from '@/app/layouts/AuthLayout';
import {
  ForgotPasswordPage,
  ResetPasswordPage,
  VerifyAccountPage,
  authApi,
} from '@/features/auth';

vi.mock('@/features/auth/api/authApi', () => ({
  authApi: {
    requestPasswordReset: vi.fn(),
    resetPassword: vi.fn(),
    verifyEmail: vi.fn(),
    resendVerification: vi.fn(),
  },
}));

describe('AuthLayout, VerifyAccountPage, ForgotPasswordPage, and ResetPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authApi.verifyEmail.mockResolvedValue(undefined);
    authApi.resendVerification.mockResolvedValue(undefined);
    authApi.requestPasswordReset.mockResolvedValue(undefined);
    authApi.resetPassword.mockResolvedValue(undefined);
  });

  it('AuthLayout supports centered & split variants and renders Contact support mailto link', () => {
    const { rerender } = render(
      <MemoryRouter>
        <AuthLayout>
          <div>Centered content</div>
        </AuthLayout>
      </MemoryRouter>
    );

    expect(screen.getByText('Centered content')).toBeInTheDocument();
    expect(screen.queryByText(/one account\./i)).not.toBeInTheDocument();

    const supportLink = screen.getByRole('link', { name: /contact support/i });
    expect(supportLink).toHaveAttribute(
      'href',
      'mailto:support@tarsiq.edu.ph?subject=tarsIQ%20Support%20Request'
    );

    rerender(
      <MemoryRouter>
        <AuthLayout variant="split">
          <div>Split card</div>
        </AuthLayout>
      </MemoryRouter>
    );
    expect(screen.getByText('Split card')).toBeInTheDocument();
    expect(screen.getByText(/one account\./i)).toBeInTheDocument();
  });

  it('VerifyAccountPage displays the email and resends verification through the auth API', async () => {
    const { unmount } = render(
      <MemoryRouter
        initialEntries={[
          { pathname: '/verify-account', state: { email: 'alex.rivera@university.edu' } },
        ]}
      >
        <Routes>
          <Route path="/verify-account" element={<VerifyAccountPage />} />
          <Route path="/login" element={<div>Login page</div>} />
          <Route path="/register" element={<div>Register page</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /check your inbox\./i })).toBeInTheDocument();
    expect(screen.getByText('alex.rivera@university.edu')).toBeInTheDocument();
    expect(screen.getByText(/no global role required\./i)).toBeInTheDocument();
    const signInLink = screen.getByRole('link', { name: /go to sign in/i });
    expect(signInLink).toHaveAttribute('href', '/login');
    expect(signInLink).toHaveAttribute('target', '_self');
    expect(screen.getByRole('link', { name: /use a different email/i })).toHaveAttribute(
      'href',
      '/register'
    );

    fireEvent.click(screen.getByRole('button', { name: /resend verification email/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/if an unverified account uses that email/i);
    expect(authApi.resendVerification).toHaveBeenCalledWith('alex.rivera@university.edu');

    unmount();

    render(
      <MemoryRouter initialEntries={['/verify-account']}>
        <VerifyAccountPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/your email address/i)).toBeInTheDocument();
  });

  it('verifies an account from the email-link token', async () => {
    render(
      <MemoryRouter initialEntries={['/verify-account?token=valid-token']}>
        <Routes>
          <Route path="/verify-account" element={<VerifyAccountPage />} />
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: /email verified/i })).toBeInTheDocument();
    expect(authApi.verifyEmail).toHaveBeenCalledWith('valid-token');
  });

  it('ForgotPasswordPage validates email, calls authApi.requestPasswordReset, and supports resend', async () => {
    render(
      <MemoryRouter initialEntries={['/forgot-password']}>
        <Routes>
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<div>Reset page</div>} />
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('PASSWORD HELP')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));
    expect(await screen.findByText(/^enter a valid email address\.$/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'alex.rivera@university.edu' },
    });
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

    expect(await screen.findByText('EMAIL SENT')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /check your inbox\./i })).toBeInTheDocument();
    expect(screen.getAllByText(/al\*+@university\.edu/).length).toBeGreaterThan(0);
    expect(screen.getByText(/your link expires in 30 minutes\./i)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /back to sign in/i })[0]).toHaveAttribute('href', '/login');
    expect(authApi.requestPasswordReset).toHaveBeenCalledWith('alex.rivera@university.edu');

    fireEvent.click(screen.getByRole('button', { name: /resend reset link/i }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/reset link resent/i);
    });

    expect(authApi.requestPasswordReset).toHaveBeenCalledTimes(2);
  });

  it('ResetPasswordPage guards missing token, validates password rules, and calls authApi.resetPassword', async () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/reset-password']}>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/forgot-password" element={<div>Forgot page</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(
      screen.getByText(/this reset link is missing its token\. request a new link\./i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /update password/i })).toBeDisabled();
    unmount();

    render(
      <MemoryRouter initialEntries={['/reset-password?token=real-reset-token']}>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('A FRESH START')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^new password/i), {
      target: { value: 'short' },
    });
    fireEvent.change(screen.getByLabelText(/^confirm new password/i), {
      target: { value: 'different' },
    });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    expect(await screen.findByText(/password must be at least 8 characters\./i)).toBeInTheDocument();
    expect(screen.getByText(/your passwords do not match\./i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^new password/i), {
      target: { value: 'NewSecure123' },
    });
    fireEvent.change(screen.getByLabelText(/^confirm new password/i), {
      target: { value: 'NewSecure123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    expect(await screen.findByText('ALL SET')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /a fresh start awaits\./i })).toBeInTheDocument();
    const mascots = screen.getAllByTestId('tarsi-mascot');
    expect(mascots).toHaveLength(2);
    expect(mascots.some((el) => el.style.width === '120px')).toBe(true);
    expect(screen.getByRole('status')).toHaveTextContent(/password has been updated/i);
    expect(screen.getByRole('link', { name: /^sign in$/i })).toHaveAttribute('href', '/login');
    expect(authApi.resetPassword).toHaveBeenCalledWith('real-reset-token', 'NewSecure123');
  });
});
