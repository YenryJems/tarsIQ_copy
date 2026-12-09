import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ProctorTriageTab from '@/features/attempts/components/ProctorTriageTab';
import { attemptApi } from '@/features/attempts/api/attemptApi';
import { quizApi } from '@/features/quizzes/api/quizApi';

function renderWithQuery(ui) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const SAMPLE_QUIZZES = [
  {
    id: 10,
    title: 'Operating Systems Midterm',
    published: true,
    difficulty: 'MEDIUM',
    timeLimitMinutes: 30,
    questionCount: 4,
  },
  {
    id: 11,
    title: 'Database Normalization Quiz',
    published: false,
    difficulty: 'EASY',
    timeLimitMinutes: 15,
    questionCount: 5,
  },
];

const SAMPLE_ATTEMPTS = [
  {
    id: 501,
    quizId: 10,
    quizTitle: 'Operating Systems Midterm',
    testTakerName: 'Alan Turing',
    testTakerEmail: 'alan@example.com',
    score: 3,
    totalQuestions: 4,
    totalTabSwitches: 2,
    totalFullscreenExits: 1,
    totalTimeSeconds: 51,
    answeredQuestionsCount: 2,
    averageFinishTimeSeconds: 25.5,
    triageStatus: 'NEEDS_WATCHING',
    proctorApproved: false,
    proctorNote: null,
    submittedAt: '2026-11-25T10:00:00Z',
    answers: [
      {
        id: 1,
        questionOrder: 1,
        questionText: 'What is a semaphore?',
        selectedOption: 'A',
        correctOption: 'A',
        correct: true,
        timeSpentSeconds: 30,
        expectedTimeSeconds: 40,
        tabSwitches: 1,
        fullscreenExits: 1,
        flagged: true,
        flagReason: 'TAB_SWITCH,FULLSCREEN_EXIT',
      },
      {
        id: 2,
        questionOrder: 2,
        questionText: 'Explain deadlock prevention.',
        selectedOption: 'B',
        correctOption: 'B',
        correct: true,
        timeSpentSeconds: 21,
        expectedTimeSeconds: 40,
        tabSwitches: 1,
        fullscreenExits: 0,
        flagged: false,
        flagReason: null,
      },
    ],
    microDefenses: [],
  },
];

describe('ProctorTriageTab', () => {
  it('shows room exams, renders clickable horizontal attempt bars, and opens right-side review drawer to approve or flag', async () => {
    const user = userEvent.setup();
    const triageSpy = vi.spyOn(attemptApi, 'triageAttempt').mockResolvedValueOnce({
      ...SAMPLE_ATTEMPTS[0],
      triageStatus: 'VERIFIED',
      proctorApproved: true,
      proctorNote: 'Verified after oral check-in',
    });

    renderWithQuery(
      <ProctorTriageTab
        room={{ id: 7, title: 'CS301 Operating Systems' }}
        quizzes={SAMPLE_QUIZZES}
        attempts={SAMPLE_ATTEMPTS}
      />
    );

    // Level 1: All exams visible (including 0-attempt quiz)
    expect(screen.getByText('Operating Systems Midterm')).toBeInTheDocument();
    expect(screen.getByText('Database Normalization Quiz')).toBeInTheDocument();
    expect(screen.getByText('1 flagged')).toBeInTheDocument();

    // Open first exam attempts list
    const openButtons = screen.getAllByRole('button', { name: /Open attempts/i });
    await user.click(openButtons[0]);

    // Level 2: Clean clickable horizontal bar with essential summary info
    const attemptBar = screen.getByRole('listitem', { name: /Review attempt for Alan Turing/i });
    expect(attemptBar).toBeInTheDocument();
    expect(screen.getByText('3/4')).toBeInTheDocument();
    expect(screen.getByText('51s')).toBeInTheDocument();
    expect(screen.getByText('25.5s/item')).toBeInTheDocument();

    // Click anywhere on the horizontal bar to open the spacious right drawer
    await user.click(attemptBar);

    const drawer = screen.getByRole('dialog', { name: /Review attempt for Alan Turing/i });
    expect(drawer).toBeInTheDocument();
    expect(screen.getByText(/2 tab · 1 exit/i)).toBeInTheDocument();

    await user.type(
      screen.getByLabelText(/Internal proctor review note/i),
      'Verified after oral check-in'
    );
    await user.click(screen.getByRole('button', { name: /Approve & verify/i }));

    await waitFor(() => {
      expect(triageSpy).toHaveBeenCalledWith(501, {
        approved: true,
        proctorNote: 'Verified after oral check-in',
      });
    });

    expect(await screen.findByText('Attempt marked Verified.')).toBeInTheDocument();
    triageSpy.mockRestore();
  });

  it('supports per-student reopening inside drawer, manual Proctor essay grading, and reopen-for-all', async () => {
    const user = userEvent.setup({ delay: null });
    const attemptsWithEssay = [
      {
        ...SAMPLE_ATTEMPTS[0],
        reopenAllowed: false,
        pendingManualGradeCount: 1,
        answers: [
          ...SAMPLE_ATTEMPTS[0].answers,
          {
            id: 3,
            questionOrder: 3,
            questionType: 'ESSAY',
            questionText: 'Explain context switching.',
            answerText: 'Saving CPU registers into PCB and restoring another task.',
            referenceAnswer: 'Mention PCB and CPU registers.',
            correct: false,
            manuallyGraded: false,
            timeSpentSeconds: 95,
            expectedTimeSeconds: 120,
            tabSwitches: 0,
            fullscreenExits: 0,
            flagged: false,
            flagReason: null,
          },
        ],
      },
    ];

    const reopenStudentSpy = vi.spyOn(attemptApi, 'reopenAttempt').mockResolvedValueOnce({
      ...attemptsWithEssay[0],
      reopenAllowed: true,
    });
    const reopenAllSpy = vi.spyOn(quizApi, 'updateQuizAccess').mockResolvedValueOnce({
      ...SAMPLE_QUIZZES[0],
      allowRetake: true,
    });
    const gradeEssaySpy = vi.spyOn(attemptApi, 'gradeAttemptAnswer').mockResolvedValueOnce({
      ...attemptsWithEssay[0],
      reopenAllowed: true,
      score: 4,
      pendingManualGradeCount: 0,
      answers: [
        ...SAMPLE_ATTEMPTS[0].answers,
        {
          id: 3,
          questionOrder: 3,
          questionType: 'ESSAY',
          questionText: 'Explain context switching.',
          answerText: 'Saving CPU registers into PCB and restoring another task.',
          referenceAnswer: 'Mention PCB and CPU registers.',
          correct: true,
          manuallyGraded: true,
          timeSpentSeconds: 95,
          expectedTimeSeconds: 120,
          tabSwitches: 0,
          fullscreenExits: 0,
          flagged: false,
          flagReason: null,
        },
      ],
    });

    renderWithQuery(
      <ProctorTriageTab
        room={{ id: 7, title: 'CS301 Operating Systems' }}
        quizzes={SAMPLE_QUIZZES}
        attempts={attemptsWithEssay}
      />
    );

    const openButtons = screen.getAllByRole('button', { name: /Open attempts/i });
    await user.click(openButtons[0]);

    // Click horizontal bar to open drawer
    await user.click(screen.getByRole('listitem', { name: /Review attempt for Alan Turing/i }));

    // 1. Per-student reopen inside drawer
    await user.click(screen.getByRole('button', { name: /Reopen exam for Alan Turing/i }));
    await waitFor(() => {
      expect(reopenStudentSpy).toHaveBeenCalledWith(501, { reopened: true });
    });

    // 2. Manually grade Essay item as correct inside drawer
    expect(screen.getByText(/Saving CPU registers into PCB/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Mark correct/i }));
    await waitFor(() => {
      expect(gradeEssaySpy).toHaveBeenCalledWith(501, 3, { correct: true });
    });
    expect(await screen.findByText(/Essay marked correct/i)).toBeInTheDocument();

    // 3. Close drawer, then click Reopen for all
    await user.click(screen.getByRole('button', { name: /Close review panel/i }));
    await user.click(screen.getByRole('button', { name: /Reopen for all/i }));
    await waitFor(() => {
      expect(reopenAllSpy).toHaveBeenCalledWith(10, { allowRetake: true });
    });
    expect(await screen.findByText('Open (All)')).toBeInTheDocument();

    reopenStudentSpy.mockRestore();
    reopenAllSpy.mockRestore();
    gradeEssaySpy.mockRestore();
  });

  it('allows setting an exam deadline inline and requires a double button click to delete student data', async () => {
    const user = userEvent.setup({ delay: null });
    const deadlineSpy = vi.spyOn(quizApi, 'updateQuizAccess').mockResolvedValueOnce({
      ...SAMPLE_QUIZZES[0],
      deadlineAt: '2026-12-01T15:00:00.000Z',
    });
    const deleteSpy = vi.spyOn(attemptApi, 'deleteAttempt').mockResolvedValueOnce(undefined);

    renderWithQuery(
      <ProctorTriageTab
        room={{ id: 7, title: 'CS301 Operating Systems' }}
        quizzes={SAMPLE_QUIZZES}
        attempts={SAMPLE_ATTEMPTS}
      />
    );

    await user.click(screen.getAllByRole('button', { name: /Open attempts/i })[0]);

    // 1. Set exam deadline inline
    const deadlineInput = screen.getByLabelText(/Deadline/i);
    await user.type(deadlineInput, '2026-12-01T23:00');
    await user.click(screen.getByRole('button', { name: /Save deadline/i }));
    await waitFor(() => {
      expect(deadlineSpy).toHaveBeenCalledWith(
        10,
        expect.objectContaining({ clearDeadline: false, deadlineAt: expect.any(String) })
      );
    });

    // 2. Open drawer and verify double-button-click safeguard next to Reopen
    await user.click(screen.getByRole('listitem', { name: /Review attempt for Alan Turing/i }));
    const firstDeleteBtn = screen.getByRole('button', { name: /Delete data for Alan Turing/i });
    await user.click(firstDeleteBtn);

    // 1st click must NOT delete — only arm confirmation
    expect(deleteSpy).not.toHaveBeenCalled();
    const confirmDeleteBtn = screen.getByRole('button', {
      name: /Confirm permanent delete for Alan Turing/i,
    });
    expect(confirmDeleteBtn).toHaveTextContent(/Click again to delete/i);

    // 2nd click permanently deletes and removes the student from the list
    await user.click(confirmDeleteBtn);
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(501);
    });
    expect(
      screen.queryByRole('listitem', { name: /Review attempt for Alan Turing/i })
    ).not.toBeInTheDocument();

    deadlineSpy.mockRestore();
    deleteSpy.mockRestore();
  });
});
