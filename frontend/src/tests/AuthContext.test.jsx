import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '@/features/auth';

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  currentUser: vi.fn(),
  refreshAccessToken: vi.fn(),
  getAccessToken: vi.fn(),
  setAccessToken: vi.fn(),
  subscribeToAccessToken: vi.fn(),
}));

vi.mock('@/features/auth/api/authApi', () => ({
  authApi: {
    login: mocks.login,
    register: mocks.register,
    currentUser: mocks.currentUser,
    logout: vi.fn(),
  },
}));

vi.mock('@/lib/httpClient', () => ({
  refreshAccessToken: mocks.refreshAccessToken,
  toApiError: (error) => error,
}));

vi.mock('@/lib/accessToken', () => ({
  getAccessToken: mocks.getAccessToken,
  setAccessToken: mocks.setAccessToken,
  subscribeToAccessToken: mocks.subscribeToAccessToken,
}));

vi.mock('@/features/auth/utils/devAdminPreview', () => ({
  clearDevelopmentDemoSession: vi.fn(),
  getDevelopmentDemoSession: () => null,
  loginAsDevelopmentDemo: () => null,
}));

function AuthStatus() {
  const { login, register, status, user } = useAuth();
  const [result, setResult] = useState(null);

  const signIn = () => {
    login({ email: 'jane@example.com', password: 'password123', rememberMe: true })
      .then(() => setResult('signed in'))
      .catch(() => setResult('sign in failed'));
  };

  const signUp = () => {
    register({
      firstName: 'Jane',
      lastName: 'Doe',
      email: 'jane@example.com',
      password: 'password123',
    })
      .then(() => setResult('registered'))
      .catch(() => setResult('registration failed'));
  };

  return (
    <>
      <p>{status}</p>
      {user ? <p>{user.role}</p> : null}
      {result ? <p>{result}</p> : null}
      <button onClick={signIn}>Sign in</button>
      <button onClick={signUp}>Register</button>
    </>
  );
}

describe('AuthProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAccessToken.mockReturnValue(null);
    mocks.subscribeToAccessToken.mockReturnValue(() => {});
    mocks.refreshAccessToken.mockRejectedValue({ status: 401 });
    mocks.login.mockResolvedValue({ accessToken: 'access-token' });
    mocks.register.mockResolvedValue(undefined);
    mocks.currentUser.mockResolvedValue({
      id: 1,
      email: 'jane@example.com',
      role: 'USER',
    });
  });

  it('accepts the backend USER role after login', async () => {
    render(
      <AuthProvider>
        <AuthStatus />
      </AuthProvider>
    );

    await waitFor(() => expect(screen.getByText('anonymous')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('authenticated')).toBeInTheDocument();
    expect(await screen.findByText('signed in')).toBeInTheDocument();
    expect(screen.getByText('USER')).toBeInTheDocument();
    expect(mocks.login).toHaveBeenCalledWith({
      email: 'jane@example.com',
      password: 'password123',
      rememberMe: true,
    });
    expect(mocks.currentUser).toHaveBeenCalledOnce();
  });

  it('leaves registration unauthenticated until email verification', async () => {
    render(
      <AuthProvider>
        <AuthStatus />
      </AuthProvider>
    );

    await waitFor(() => expect(screen.getByText('anonymous')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));

    expect(await screen.findByText('anonymous')).toBeInTheDocument();
    expect(await screen.findByText('registered')).toBeInTheDocument();
    expect(mocks.register).toHaveBeenCalledWith({
      firstName: 'Jane',
      lastName: 'Doe',
      email: 'jane@example.com',
      password: 'password123',
    });
    expect(mocks.setAccessToken).not.toHaveBeenCalled();
    expect(mocks.currentUser).not.toHaveBeenCalled();
  });
});
