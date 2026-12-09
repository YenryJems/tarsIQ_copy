import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginForm, LoginPage } from '@/features/auth';
import { ApiError } from '@/lib/httpClient';

const loginMock = vi.fn();
const authState = {
  sessionError: null,
};

vi.mock('@/features/auth/context/useAuth', () => ({
  useAuth: () => ({
    login: loginMock,
    sessionError: authState.sessionError,
  }),
}));

function ProtectedDestination() {
  const location = useLocation();
  return <div>Protected destination {location.search}</div>;
}

function renderLoginPage(initialEntry = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<div>Rooms dashboard</div>} />
        <Route path="/protected" element={<ProtectedDestination />} />
        <Route path="/forgot-password" element={<div>Forgot password page</div>} />
        <Route path="/register" element={<div>Register page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('LoginForm and LoginPage', () => {
  beforeEach(() => {
    loginMock.mockReset();
    authState.sessionError = null;
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('renders Figma split layout, password visibility toggle, Remember me, and non-legacy dev copy', () => {
    const { container } = renderLoginPage();

    const mascots = screen.getAllByTestId('tarsi-mascot');
    expect(mascots).toHaveLength(2);
    expect(mascots.some((el) => el.style.width === '280px')).toBe(true);
    expect(screen.getByText(/one account\./i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /good to see you again\./i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^email/i)).toBeInTheDocument();

    const passwordInput = screen.getByLabelText(/^password/i);
    expect(passwordInput).toHaveAttribute('type', 'password');

    const toggleButton = screen.getByRole('button', { name: 'Show password' });
    fireEvent.click(toggleButton);
    expect(passwordInput).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    expect(screen.getByRole('checkbox', { name: /remember me/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^sign in$/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /forgot password\?/i })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
    expect(screen.getByRole('link', { name: /create an account/i })).toHaveAttribute(
      'href',
      '/register'
    );

    const text = container.textContent || '';
    expect(text).not.toMatch(/teacher account/i);
    expect(text).not.toMatch(/student account/i);
  });

  it('submits credentials with the Remember me choice without storing tokens in browser storage', async () => {
    loginMock.mockResolvedValue({ id: 1, email: 'alex@tarsiq.edu', role: 'USER' });
    renderLoginPage();

    fireEvent.change(screen.getByLabelText(/^email/i), {
      target: { value: 'alex@tarsiq.edu' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: /remember me/i }));
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith({
        email: 'alex@tarsiq.edu',
        password: 'password123',
        rememberMe: true,
      });
    });

    expect(await screen.findByText('Rooms dashboard')).toBeInTheDocument();
    expect(window.localStorage).toHaveLength(0);
    expect(window.sessionStorage).toHaveLength(0);
  });

  it('preserves location.state banners and redirects to from.pathname + from.search after sign in', async () => {
    loginMock.mockResolvedValue({ id: 1, email: 'alex@tarsiq.edu', role: 'USER' });
    renderLoginPage({
      pathname: '/login',
      state: {
        notice: 'Your account is ready.',
        from: { pathname: '/protected', search: '?code=ABC123' },
      },
    });

    expect(screen.getByText('Your account is ready.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'alex@tarsiq.edu' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByText('Protected destination ?code=ABC123')).toBeInTheDocument();
  });

  it('shows backend email verification error message instead of generic invalid credentials on 401', async () => {
    loginMock.mockRejectedValue(
      new ApiError('Please verify your email address before signing in.', { status: 401 })
    );
    render(
      <MemoryRouter>
        <LoginForm embedded />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'unverified@tarsiq.edu' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(
      await screen.findByText('Please verify your email address before signing in.')
    ).toBeInTheDocument();
    expect(screen.queryByText('Invalid email or password')).not.toBeInTheDocument();
  });

  it('shows validation errors for empty submit and API errors on failure', async () => {
    loginMock.mockRejectedValue(new ApiError('Invalid email or password', { status: 401 }));
    render(
      <MemoryRouter>
        <LoginForm embedded />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(await screen.findByText(/enter your email and password to sign in/i)).toBeInTheDocument();
    expect(loginMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/^email/i), {
      target: { value: 'alex@tarsiq.edu' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: 'wrongpass' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
    expect(
      screen.getByText(/please check your email and password and try again\./i)
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^email/i)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/^password/i)).toHaveAttribute('aria-invalid', 'true');

    // Editing a field clears the red credential error highlight
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: 'betterpass' },
    });
    expect(screen.getByLabelText(/^email/i)).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/^password/i)).not.toHaveAttribute('aria-invalid', 'true');
  });
});
