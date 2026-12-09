import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { attemptApi } from '@/features/attempts';
import { buildAccuracyTrendSeries } from '@/features/attempts/utils/attemptMetrics';
import TestTakerMaterialsAndExams from '@/features/materials/components/TestTakerMaterialsAndExams';
import TestTakerRoomOverview from '@/features/rooms/components/TestTakerRoomOverview';

vi.mock('@/features/auth/context/useAuth', () => ({
  useAuth: () => ({
    user: { id: 2, firstName: 'Alan', lastName: 'Turing', email: 'alan@example.com' },
  }),
}));

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

function renderWithProviders(ui) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/rooms/7']}>
        <Routes>
          <Route path="/rooms/7" element={ui} />
          <Route path="/rooms/7/exams/:quizId/consent" element={<div>Exam Consent Screen</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('TestTaker Exams (Completed tab, Deadlines & Precaution Retake) and Combined Overview', () => {
  it('moves completed exams to Completed tab, enforces precaution checkbox before deleting to retake, and blocks expired exams', async () => {
    const user = userEvent.setup({ delay: null });
    const deleteSpy = vi.spyOn(attemptApi, 'deleteAttempt').mockResolvedValueOnce(null);

    const quizzes = [
      {
        id: 10,
        title: 'Completed Reopened Midterm',
        difficulty: 'MEDIUM',
        timeLimitMinutes: 20,
        questionCount: 5,
        materialFilename: 'notes.pdf',
        allowRetake: false,
        deadlineAt: '2099-12-31T23:59:00Z',
      },
      {
        id: 11,
        title: 'Expired Quiz',
        difficulty: 'EASY',
        timeLimitMinutes: 15,
        questionCount: 3,
        materialFilename: 'Manual exam',
        allowRetake: false,
        deadlineAt: '2020-01-01T00:00:00Z',
      },
    ];

    const attempts = [
      {
        id: 501,
        quizId: 10,
        quizTitle: 'Completed Reopened Midterm',
        score: 4,
        totalQuestions: 5,
        totalTimeSeconds: 120,
        answeredQuestionsCount: 5,
        averageFinishTimeSeconds: 24,
        reopenAllowed: true,
        triageStatus: 'NEEDS_WATCHING',
        proctorNote: 'Internal suspicion note that must stay hidden',
      },
    ];

    renderWithProviders(
      <TestTakerMaterialsAndExams
        room={{ id: 7, title: 'Operating Systems', proctorName: 'Ada Lovelace' }}
        mode="exams"
        quizzes={quizzes}
        attempts={attempts}
      />
    );

    // Available tab only shows uncompleted exam (Expired Quiz) and disables Start
    expect(screen.queryByText('Completed Reopened Midterm')).not.toBeInTheDocument();
    expect(screen.getByText('Expired Quiz')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Deadline passed/i })).toBeDisabled();

    // Switch to Completed tab — student-specific reopen enabled, zero flag/investigation leaks
    await user.click(screen.getByRole('tab', { name: /Completed/i }));
    expect(screen.getByText('Completed Reopened Midterm')).toBeInTheDocument();
    expect(screen.getByText(/4\/5 · 80%/)).toBeInTheDocument();
    expect(screen.getByText(/Reopened for you by proctor/i)).toBeInTheDocument();
    expect(screen.queryByText(/Needs watching/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Internal suspicion note that must stay hidden/i)
    ).not.toBeInTheDocument();

    // Open precaution popup for Delete attempt & retake
    await user.click(screen.getByRole('button', { name: /Delete attempt & retake/i }));
    const confirmBtn = screen.getByRole('button', { name: /Yes, delete & retake exam/i });
    expect(confirmBtn).toBeDisabled();

    // Check precaution acknowledgement box -> unlocks confirm button
    await user.click(screen.getByRole('checkbox'));
    expect(confirmBtn).toBeEnabled();

    await user.click(confirmBtn);
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(501);
    });
    expect(await screen.findByText('Exam Consent Screen')).toBeInTheDocument();
    deleteSpy.mockRestore();
  });

  it('combines performance stats inside TestTakerRoomOverview without exposing flags or proctor notes', () => {
    renderWithProviders(
      <TestTakerRoomOverview
        room={{ id: 7, title: 'Operating Systems', proctorName: 'Ada Lovelace' }}
        materials={[]}
        quizzes={[]}
        attempts={[
          {
            id: 501,
            quizId: 10,
            quizTitle: 'Midterm Assessment',
            score: 9,
            totalQuestions: 10,
            totalTimeSeconds: 200,
            answeredQuestionsCount: 10,
            averageFinishTimeSeconds: 20,
            triageStatus: 'NEEDS_WATCHING',
            proctorNote: 'Internal investigation note.',
          },
        ]}
        onSelectSection={vi.fn()}
      />
    );

    expect(screen.getByText(/Recent Completed Exams/i)).toBeInTheDocument();
    expect(screen.getByText('9/10 · 90%')).toBeInTheDocument();
    expect(screen.getAllByText('Submitted').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/Example data/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Needs watching/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Internal investigation note/i)).not.toBeInTheDocument();
  });

  it('builds chronological accuracy-over-time series (%) from completed exams across dates', () => {
    const series = buildAccuracyTrendSeries([
      {
        id: 2,
        quizId: 20,
        quizTitle: 'Final Quiz',
        score: 9,
        totalQuestions: 10,
        submittedAt: '2026-11-26T14:00:00Z',
      },
      {
        id: 1,
        quizId: 10,
        quizTitle: 'Midterm Quiz',
        score: 3,
        totalQuestions: 5,
        submittedAt: '2026-11-20T09:00:00Z',
      },
    ]);

    expect(series).toHaveLength(2);
    expect(series[0].quizTitle).toBe('Midterm Quiz');
    expect(series[0].accuracy).toBe(60);
    expect(series[0].score).toBe(3);
    expect(series[0].totalQuestions).toBe(5);
    expect(series[1].quizTitle).toBe('Final Quiz');
    expect(series[1].accuracy).toBe(90);
  });
});
