import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/features/auth';

const { authState } = vi.hoisted(() => ({
  authState: { status: 'anonymous', user: null, sessionError: null },
}));

vi.mock('@/features/auth/context/useAuth', () => ({
  useAuth: () => authState,
}));

function renderProtectedRoute(initialPath) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<p>Rooms dashboard</p>} />
        </Route>
        <Route path="/login" element={<p>Sign-in page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    authState.status = 'anonymous';
    authState.user = null;
    authState.sessionError = null;
  });

  it('sends unauthenticated visitors to sign in', () => {
    renderProtectedRoute('/dashboard');
    expect(screen.getByText('Sign-in page')).toBeInTheDocument();
  });

  it('renders the workspace for an authenticated user', () => {
    authState.status = 'authenticated';
    authState.user = { id: 1, email: 'user@example.com', role: 'USER' };
    renderProtectedRoute('/dashboard');
    expect(screen.getByText('Rooms dashboard')).toBeInTheDocument();
  });
});
