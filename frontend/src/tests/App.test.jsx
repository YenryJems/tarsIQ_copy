import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '@/App';

vi.mock('@/features/auth/context/AuthContext', () => ({
  AuthProvider: ({ children }) => children,
}));

vi.mock('@/features/auth/context/useAuth', () => ({
  useAuth: () => ({
    status: 'anonymous',
    user: null,
    login: vi.fn(),
    register: vi.fn(),
  }),
}));

describe('App', () => {
  it('shows the public homepage aligned to tarsIQ room-based assessment without legacy copy', () => {
    const { container } = render(<App />);
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /smarter quizzes\. fairer results\. lasting knowledge\./i,
      })
    ).toBeInTheDocument();

    expect(screen.queryByLabelText(/^password/i)).not.toBeInTheDocument();
    const signInLinks = screen.getAllByRole('link', { name: /^sign in$/i });
    expect(signInLinks.length).toBeGreaterThanOrEqual(1);
    signInLinks.forEach((link) => expect(link).toHaveAttribute('href', '/login'));
    const getStartedLinks = screen.getAllByRole('link', { name: /get started/i });
    expect(getStartedLinks.length).toBeGreaterThanOrEqual(2);
    getStartedLinks.forEach((link) => expect(link).toHaveAttribute('href', '/register'));

    expect(screen.getByText(/material-grounded ai quizzes/i)).toBeInTheDocument();
    expect(screen.getByText(/ai micro-defense & human review/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /support, not surveillance\./i })).toBeInTheDocument();

    const fullText = container.textContent || '';
    expect(fullText).not.toMatch(/rag-based/i);
    expect(fullText).not.toMatch(/forgetting prediction/i);
    expect(fullText).not.toMatch(/teacher account/i);
    expect(fullText).not.toMatch(/student account/i);
  });
});
