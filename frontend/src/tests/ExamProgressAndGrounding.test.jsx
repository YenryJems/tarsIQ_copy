import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptApi } from '@/features/attempts/api/attemptApi';
import ExamConsentPage from '@/features/attempts/pages/ExamConsentPage';
import TimedAssessmentPage from '@/features/attempts/pages/TimedAssessmentPage';
import { quizApi } from '@/features/quizzes/api/quizApi';

vi.mock('@/features/auth/context/useAuth', () => ({
  useAuth: () => ({
    user: { id: 42, firstName: 'Alan', lastName: 'Turing', email: 'alan@example.com' },
  }),
}));

function renderRoute(initialEntry, element, path) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path={path} element={element} />
          <Route path="/rooms/:roomId/exams/:quizId/take" element={<div>Active Exam Screen</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Ungrounded Exam Consent Warning & Auto-Saved Exam Progress', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('warns test takers and requires extra acknowledgement before starting an UNGROUNDED exam', async () => {
    const user = userEvent.setup({ delay: null });
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    const quizSpy = vi.spyOn(quizApi, 'getQuizById').mockResolvedValueOnce({
      id: 77,
      roomId: 12,
      title: 'General Aptitude Check',
      difficulty: 'MEDIUM',
      groundingMode: 'UNGROUNDED',
      timeLimitMinutes: 20,
      questions: [{ id: 1, questionType: 'MULTIPLE_CHOICE', questionText: 'Q1?' }],
    });

    renderRoute(
      '/rooms/12/exams/77/consent',
      <ExamConsentPage />,
      '/rooms/:roomId/exams/:quizId/consent'
    );

    expect(
      await screen.findByText(/Heads up: Not grounded in room study materials/i)
    ).toBeInTheDocument();

    const startBtn = screen.getByRole('button', { name: /Agree & start exam/i });
    expect(startBtn).toBeDisabled();

    // Checking only rules consent is not enough for UNGROUNDED exams
    await user.click(screen.getByLabelText(/I understand the exam rules/i));
    expect(startBtn).toBeDisabled();

    // Checking ungrounded acknowledgement unlocks start
    await user.click(screen.getByLabelText(/not grounded in the uploaded room study materials/i));
    expect(startBtn).toBeEnabled();

    await user.click(startBtn);
    expect(openSpy).toHaveBeenCalledWith('/rooms/12/exams/77/take', '_blank');
    expect(await screen.findByText('Active Exam Screen')).toBeInTheDocument();
    openSpy.mockRestore();
    quizSpy.mockRestore();
  });

  it('does not navigate the consent tab when the dedicated exam tab opens successfully', async () => {
    const user = userEvent.setup({ delay: null });
    const fakeTab = { closed: false, opener: window };
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(fakeTab);
    const quizSpy = vi.spyOn(quizApi, 'getQuizById').mockResolvedValueOnce({
      id: 78,
      roomId: 12,
      title: 'Grounded Quiz',
      difficulty: 'EASY',
      groundingMode: 'GROUNDED',
      timeLimitMinutes: 15,
      questions: [{ id: 1, questionType: 'MULTIPLE_CHOICE', questionText: 'Q1?' }],
    });

    renderRoute(
      '/rooms/12/exams/78/consent',
      <ExamConsentPage />,
      '/rooms/:roomId/exams/:quizId/consent'
    );

    const startBtn = await screen.findByRole('button', { name: /Agree & start exam/i });
    await user.click(screen.getByLabelText(/I understand the exam rules/i));
    await user.click(startBtn);

    expect(openSpy).toHaveBeenCalledWith('/rooms/12/exams/78/take', '_blank');
    expect(fakeTab.opener).toBeNull();
    expect(screen.queryByText('Active Exam Screen')).not.toBeInTheDocument();
    expect(await screen.findByText(/opened in a dedicated browser tab/i)).toBeInTheDocument();
    openSpy.mockRestore();
    quizSpy.mockRestore();
  });

  it('restores saved exam progress on load, removes offline mock toggle, and saves progress to backend', async () => {
    const user = userEvent.setup({ delay: null });
    const quizSpy = vi.spyOn(quizApi, 'getQuizById').mockResolvedValueOnce({
      id: 88,
      roomId: 12,
      title: 'Resilient Midterm',
      difficulty: 'MEDIUM',
      groundingMode: 'GROUNDED',
      timeLimitMinutes: 20,
      questions: [
        {
          id: 101,
          questionOrder: 1,
          questionType: 'MULTIPLE_CHOICE',
          questionText: 'What is FIFO?',
          optionA: 'Queue',
          optionB: 'Stack',
          optionC: 'Tree',
          optionD: 'Graph',
        },
        {
          id: 102,
          questionOrder: 2,
          questionType: 'IDENTIFICATION',
          questionText: 'Main processor acronym?',
        },
      ],
    });

    const getProgressSpy = vi.spyOn(attemptApi, 'getExamProgress').mockResolvedValueOnce({
      quizId: 88,
      currentIndex: 1,
      remainingSeconds: 615,
      answers: {
        101: { selectedOption: 'A', answerText: null },
        102: { selectedOption: null, answerText: 'CPU' },
      },
      timeSpentSeconds: { 101: 20, 102: 10 },
      markedForReview: {},
      updatedAt: '2026-11-26T00:05:00Z',
    });

    const saveProgressSpy = vi.spyOn(attemptApi, 'saveExamProgress').mockResolvedValue({
      quizId: 88,
      currentIndex: 1,
      remainingSeconds: 615,
      answers: {
        101: { selectedOption: 'A', answerText: null },
        102: { selectedOption: null, answerText: 'CPU' },
      },
      timeSpentSeconds: { 101: 20, 102: 10 },
      markedForReview: {},
      updatedAt: '2026-11-26T00:05:15Z',
    });

    renderRoute(
      '/rooms/12/exams/88/take',
      <TimedAssessmentPage />,
      '/rooms/:roomId/exams/:quizId/take'
    );

    // Restores question 2, typed Identification answer, and restored banner
    expect(await screen.findByText(/Saved exam progress restored/i)).toBeInTheDocument();
    expect(screen.getByText('Main processor acronym?')).toBeInTheDocument();
    expect(screen.getByDisplayValue('CPU')).toBeInTheDocument();

    // Offline mock fallback toggle is completely gone
    expect(screen.queryByText(/Offline mock fallback/i)).not.toBeInTheDocument();

    // Clicking live save status pill triggers immediate server progress sync
    await user.click(screen.getByRole('button', { name: /Exam auto-save status/i }));
    await waitFor(() => {
      expect(saveProgressSpy).toHaveBeenCalledWith(
        88,
        expect.objectContaining({
          currentIndex: 1,
          answers: expect.objectContaining({
            101: { selectedOption: 'A', answerText: null },
            102: { selectedOption: null, answerText: 'CPU' },
          }),
        })
      );
    });

    quizSpy.mockRestore();
    getProgressSpy.mockRestore();
    saveProgressSpy.mockRestore();
  });

  it('enforces exclusive fullscreen cover screen and auto-saves fullscreenExits when unlocked', async () => {
    const user = userEvent.setup({ delay: null });

    let activeFullscreenElement = null;
    const origRequestFullscreen = document.documentElement.requestFullscreen;
    const origFullscreenDescriptor = Object.getOwnPropertyDescriptor(document, 'fullscreenElement');

    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => activeFullscreenElement,
    });
    document.documentElement.requestFullscreen = vi.fn(async () => {
      activeFullscreenElement = document.documentElement;
      document.dispatchEvent(new Event('fullscreenchange'));
    });

    const quizSpy = vi.spyOn(quizApi, 'getQuizById').mockResolvedValueOnce({
      id: 99,
      roomId: 12,
      title: 'Fullscreen Locked Exam',
      difficulty: 'MEDIUM',
      groundingMode: 'GROUNDED',
      timeLimitMinutes: 15,
      questions: [
        {
          id: 301,
          questionOrder: 1,
          questionType: 'MULTIPLE_CHOICE',
          questionText: 'Hidden behind cover screen until fullscreen?',
          optionA: 'Yes',
          optionB: 'No',
        },
      ],
    });
    const getProgressSpy = vi.spyOn(attemptApi, 'getExamProgress').mockResolvedValueOnce(null);
    const saveProgressSpy = vi.spyOn(attemptApi, 'saveExamProgress').mockResolvedValue({
      quizId: 99,
      currentIndex: 0,
      remainingSeconds: 890,
      answers: {},
      timeSpentSeconds: {},
      markedForReview: {},
      updatedAt: '2026-11-26T00:10:00Z',
    });

    try {
      renderRoute(
        '/rooms/12/exams/99/take',
        <TimedAssessmentPage />,
        '/rooms/:roomId/exams/:quizId/take'
      );

      // Cover screen appears before entering fullscreen
      expect(await screen.findByText(/Exclusive fullscreen required/i)).toBeInTheDocument();
      const enterBtn = screen.getByRole('button', { name: /Enter fullscreen/i });
      await user.click(enterBtn);

      // Question becomes visible once in fullscreen
      expect(
        await screen.findByText('Hidden behind cover screen until fullscreen?')
      ).toBeInTheDocument();

      // Simulate user unlocking/exiting fullscreen (Esc)
      act(() => {
        activeFullscreenElement = null;
        document.dispatchEvent(new Event('fullscreenchange'));
      });

      // Branded cover screen returns AND progress is immediately auto-saved with fullscreenExits
      expect(
        await screen.findByRole('heading', { name: /Return to fullscreen to continue/i })
      ).toBeInTheDocument();
      await waitFor(() => {
        expect(saveProgressSpy).toHaveBeenCalledWith(
          99,
          expect.objectContaining({
            fullscreenExits: expect.objectContaining({ 301: 1 }),
          })
        );
      });
    } finally {
      document.documentElement.requestFullscreen = origRequestFullscreen;
      if (origFullscreenDescriptor) {
        Object.defineProperty(document, 'fullscreenElement', origFullscreenDescriptor);
      } else {
        delete document.fullscreenElement;
      }
      quizSpy.mockRestore();
      getProgressSpy.mockRestore();
      saveProgressSpy.mockRestore();
    }
  });

  it('blocks test takers from starting or taking an exam once its deadline has passed', async () => {
    const pastDeadline = new Date(Date.now() - 60_000).toISOString();
    const quizSpy = vi.spyOn(quizApi, 'getQuizById').mockResolvedValue({
      id: 105,
      roomId: 12,
      title: 'Expired Final Exam',
      difficulty: 'HARD',
      groundingMode: 'GROUNDED',
      timeLimitMinutes: 30,
      deadlineAt: pastDeadline,
      questions: [{ id: 401, questionType: 'MULTIPLE_CHOICE', questionText: 'Should be locked' }],
    });

    const { unmount } = renderRoute(
      '/rooms/12/exams/105/consent',
      <ExamConsentPage />,
      '/rooms/:roomId/exams/:quizId/consent'
    );

    expect(await screen.findByText(/Exam closed — deadline passed/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Agree & start exam/i })).toBeDisabled();
    unmount();

    const getProgressSpy = vi.spyOn(attemptApi, 'getExamProgress').mockResolvedValueOnce(null);
    renderRoute(
      '/rooms/12/exams/105/take',
      <TimedAssessmentPage />,
      '/rooms/:roomId/exams/:quizId/take'
    );

    expect(await screen.findByText(/Exam closed — deadline passed/i)).toBeInTheDocument();
    expect(screen.queryByText('Should be locked')).not.toBeInTheDocument();

    quizSpy.mockRestore();
    getProgressSpy.mockRestore();
  });

  it('deduplicates paired window.blur and visibilitychange into a single tab switch', async () => {
    const quizSpy = vi.spyOn(quizApi, 'getQuizById').mockResolvedValueOnce({
      id: 109,
      roomId: 12,
      title: 'Telemetry Dedup Quiz',
      difficulty: 'EASY',
      groundingMode: 'GROUNDED',
      timeLimitMinutes: 10,
      questions: [
        {
          id: 501,
          questionOrder: 1,
          questionType: 'MULTIPLE_CHOICE',
          questionText: 'Single switch test?',
          optionA: 'Yes',
          optionB: 'No',
          optionC: 'Maybe',
          optionD: 'None',
        },
      ],
    });
    const getProgressSpy = vi.spyOn(attemptApi, 'getExamProgress').mockResolvedValueOnce(null);
    const saveProgressSpy = vi.spyOn(attemptApi, 'saveExamProgress').mockResolvedValue({});
    const origHidden = Object.getOwnPropertyDescriptor(document, 'hidden');

    try {
      renderRoute(
        '/rooms/12/exams/109/take',
        <TimedAssessmentPage />,
        '/rooms/:roomId/exams/:quizId/take'
      );

      expect(await screen.findByText('Single switch test?')).toBeInTheDocument();

      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      act(() => {
        window.dispatchEvent(new Event('blur'));
        document.dispatchEvent(new Event('visibilitychange'));
      });

      await waitFor(() => {
        expect(saveProgressSpy).toHaveBeenCalledWith(
          109,
          expect.objectContaining({
            tabSwitches: expect.objectContaining({ 501: 1 }),
          })
        );
      });
    } finally {
      if (origHidden) {
        Object.defineProperty(document, 'hidden', origHidden);
      } else {
        delete document.hidden;
      }
      quizSpy.mockRestore();
      getProgressSpy.mockRestore();
      saveProgressSpy.mockRestore();
    }
  });
});
