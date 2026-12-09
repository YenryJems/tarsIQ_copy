import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import AiQuizStudioTab from '@/features/quizzes/components/AiQuizStudioTab';
import { quizApi } from '@/features/quizzes/api/quizApi';

function renderWithQuery(ui) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('Exam Studio ManualQuizBuilder', () => {
  it('switches to Manual exam builder even with zero materials, authors questions, and saves to DB via POST /rooms/:roomId/quizzes', async () => {
    const user = userEvent.setup({ delay: null });
    const onOpenEditor = vi.fn();
    const createSpy = vi.spyOn(quizApi, 'createManualQuiz').mockResolvedValueOnce({
      id: 88,
      roomId: 12,
      title: 'Operating Systems Practical',
      materialId: null,
      materialFilename: 'Manual exam',
      published: true,
      timeLimitMinutes: 30,
      questions: [],
    });

    renderWithQuery(
      <AiQuizStudioTab
        room={{ id: 12, title: 'CS301 Operating Systems', joinCode: 'OS2026' }}
        materials={[]}
        quizzes={[]}
        onOpenEditor={onOpenEditor}
        onGoToMaterials={vi.fn()}
      />
    );

    await user.click(screen.getAllByRole('button', { name: /Create exam/i })[0]);

    await user.type(screen.getByLabelText(/Exam title/i), 'Operating Systems Practical');
    await user.click(screen.getByRole('button', { name: '30m' }));
    await user.click(screen.getByLabelText(/Publish immediately to test takers/i));

    await user.type(screen.getByLabelText(/Question text/i), 'What does a mutex guarantee?');
    await user.type(screen.getByLabelText(/^Option A/i), 'Mutual exclusion');
    await user.type(screen.getByLabelText(/^Option B/i), 'Deadlock prevention');
    await user.type(screen.getByLabelText(/^Option C/i), 'Virtual memory paging');
    await user.type(screen.getByLabelText(/^Option D/i), 'CPU clock scaling');

    await user.click(screen.getByRole('button', { name: /Create & publish exam/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(12, {
        title: 'Operating Systems Practical',
        description: null,
        materialId: null,
        referenceMaterialIds: [],
        difficulty: 'MEDIUM',
        timeLimitMinutes: 30,
        publishImmediately: true,
        allowRetake: false,
        deadlineAt: null,
        questions: [
          {
            questionType: 'MULTIPLE_CHOICE',
            questionText: 'What does a mutex guarantee?',
            optionA: 'Mutual exclusion',
            optionB: 'Deadlock prevention',
            optionC: 'Virtual memory paging',
            optionD: 'CPU clock scaling',
            correctOption: 'A',
            acceptedAnswers: null,
            caseSensitive: false,
            referenceAnswer: null,
            explanation: null,
            difficulty: 'MEDIUM',
            expectedTimeSeconds: 35,
          },
        ],
      });
    });

    expect(onOpenEditor).toHaveBeenCalledWith(88);
    createSpy.mockRestore();
  }, 15000);

  it('authors Identification with multiple accepted answer cases and Proctor-checked Essay items', async () => {
    const user = userEvent.setup({ delay: null });
    const createSpy = vi.spyOn(quizApi, 'createManualQuiz').mockResolvedValueOnce({
      id: 99,
      roomId: 12,
      title: 'Mixed Exam',
      questions: [],
    });

    renderWithQuery(
      <AiQuizStudioTab
        room={{ id: 12, title: 'CS301 Operating Systems', joinCode: 'OS2026' }}
        materials={[
          { id: 5, originalFilename: 'week1-cpu.pdf', status: 'COMPLETED', extractedTextLength: 500 },
          { id: 6, originalFilename: 'week2-memory.pdf', status: 'COMPLETED', extractedTextLength: 700 },
        ]}
        quizzes={[]}
        onOpenEditor={vi.fn()}
        onGoToMaterials={vi.fn()}
      />
    );

    await user.click(screen.getAllByRole('button', { name: /Create exam/i })[0]);
    await user.type(screen.getByLabelText(/Exam title/i), 'Mixed Exam');
    await user.click(screen.getByRole('button', { name: /Select room materials/i }));
    await user.click(screen.getByRole('option', { name: /week1-cpu\.pdf/i }));
    await user.click(screen.getByRole('option', { name: /week2-memory\.pdf/i }));
    await user.click(screen.getByRole('button', { name: /^Done$/i }));

    // Switch Question 1 to Identification and add two accepted answer cases
    await user.selectOptions(screen.getByLabelText(/Question 1 type/i), 'IDENTIFICATION');
    await user.type(screen.getByLabelText(/Question text/i), 'What executes instructions?');
    await user.type(screen.getByLabelText(/Question 1 accepted answer 1/i), 'CPU');
    await user.click(screen.getByRole('button', { name: /Add accepted answer/i }));
    await user.type(
      screen.getByLabelText(/Question 1 accepted answer 2/i),
      'Central Processing Unit'
    );

    // Add an Essay question
    await user.click(screen.getAllByRole('button', { name: /Add essay/i })[0]);
    const textareas = screen.getAllByLabelText(/Question text/i);
    await user.type(textareas[1], 'Explain virtual memory paging.');
    await user.type(
      screen.getByLabelText(/Grading rubric/i),
      'Mention page tables and frames.'
    );

    await user.click(screen.getByRole('button', { name: /Save manual exam/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        12,
        expect.objectContaining({
          title: 'Mixed Exam',
          materialId: 5,
          referenceMaterialIds: [5, 6],
          questions: [
            expect.objectContaining({
              questionType: 'IDENTIFICATION',
              questionText: 'What executes instructions?',
              optionA: null,
              correctOption: null,
              acceptedAnswers: ['CPU', 'Central Processing Unit'],
              caseSensitive: false,
            }),
            expect.objectContaining({
              questionType: 'ESSAY',
              questionText: 'Explain virtual memory paging.',
              optionA: null,
              correctOption: null,
              referenceAnswer: 'Mention page tables and frames.',
            }),
          ],
        })
      );
    });

    createSpy.mockRestore();
  }, 15000);

  it('requires a double button click to permanently delete a room exam in Exam Studio', async () => {
    const user = userEvent.setup({ delay: null });
    const deleteSpy = vi.spyOn(quizApi, 'deleteQuiz').mockResolvedValueOnce(undefined);

    renderWithQuery(
      <AiQuizStudioTab
        room={{ id: 12, title: 'CS301 Operating Systems', joinCode: 'OS2026' }}
        materials={[]}
        quizzes={[
          {
            id: 41,
            title: 'Draft Quiz to Remove',
            published: false,
            questionCount: 3,
            difficulty: 'EASY',
            timeLimitMinutes: 15,
            materialFilename: 'Manual exam',
          },
          {
            id: 42,
            title: 'Published Midterm',
            published: true,
            questionCount: 10,
            difficulty: 'HARD',
            timeLimitMinutes: 30,
            materialFilename: 'notes.pdf',
          },
        ]}
        onOpenEditor={vi.fn()}
        onGoToMaterials={vi.fn()}
      />
    );

    // 1st click only arms confirmation (zero API calls)
    await user.click(screen.getByRole('button', { name: /Delete exam Published Midterm/i }));
    expect(deleteSpy).not.toHaveBeenCalled();

    const confirmBtn = screen.getByRole('button', {
      name: /Confirm permanent delete for Published Midterm/i,
    });
    expect(confirmBtn).toHaveTextContent(/Click again to delete/i);

    // 2nd click permanently deletes and removes exam from list
    await user.click(confirmBtn);
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(42);
    });
    expect(screen.queryByText('Published Midterm')).not.toBeInTheDocument();
    expect(screen.getByText('Draft Quiz to Remove')).toBeInTheDocument();

    deleteSpy.mockRestore();
  });

  it('connects up to 3 room materials in the top AI generator and drafts Identification & Essay deliverables', async () => {
    const user = userEvent.setup({ delay: null });
    const draftSpy = vi.spyOn(quizApi, 'draftRoomQuestions').mockResolvedValueOnce({
      suggestedTitle: 'OS Concepts Exam',
      suggestedDescription: 'Generated from 2 files',
      questionType: 'IDENTIFICATION',
      materialIds: [5, 6],
      materialFilenames: ['week1-cpu.pdf', 'diagram.png'],
      questions: [
        {
          questionType: 'IDENTIFICATION',
          questionText: 'What component executes instructions?',
          acceptedAnswers: ['CPU', 'Central Processing Unit'],
          caseSensitive: false,
          difficulty: 'MEDIUM',
          expectedTimeSeconds: 30,
        },
      ],
    });

    renderWithQuery(
      <AiQuizStudioTab
        room={{ id: 12, title: 'CS301 Operating Systems', joinCode: 'OS2026' }}
        materials={[
          { id: 5, originalFilename: 'week1-cpu.pdf', status: 'COMPLETED', extractedTextLength: 500 },
          { id: 6, originalFilename: 'diagram.png', status: 'COMPLETED', extractedTextLength: 0 },
          { id: 7, originalFilename: 'week3-io.pdf', status: 'COMPLETED', extractedTextLength: 300 },
          { id: 8, originalFilename: 'week4-fs.pdf', status: 'COMPLETED', extractedTextLength: 300 },
        ]}
        quizzes={[]}
        onOpenEditor={vi.fn()}
        onGoToMaterials={vi.fn()}
      />
    );

    await user.click(screen.getAllByRole('button', { name: /Create exam/i })[0]);

    // Open searchable MaterialPicker, select 3 materials -> 4th option becomes disabled (max 3)
    await user.click(screen.getByRole('button', { name: /Select room materials/i }));
    await user.click(screen.getByRole('option', { name: /week1-cpu\.pdf/i }));
    await user.click(screen.getByRole('option', { name: /diagram\.png/i }));
    await user.click(screen.getByRole('option', { name: /week3-io\.pdf/i }));
    expect(screen.getByRole('option', { name: /week4-fs\.pdf/i })).toBeDisabled();

    // Test search filtering inside the picker
    const searchInput = screen.getByLabelText(/Search room materials/i);
    await user.type(searchInput, 'week3');
    expect(screen.queryByRole('option', { name: /week1-cpu\.pdf/i })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: /week3-io\.pdf/i })).toBeInTheDocument();

    // Deselect 3rd, close popover, then click Identification Generate button (2nd of the 3 deliverables)
    await user.click(screen.getByRole('option', { name: /week3-io\.pdf/i }));
    await user.click(screen.getByRole('button', { name: /^Done$/i }));
    const generateButtons = screen.getAllByRole('button', { name: /^Generate$/i });
    expect(generateButtons).toHaveLength(3);
    await user.click(generateButtons[1]);

    await waitFor(() => {
      expect(draftSpy).toHaveBeenCalledWith(12, {
        materialIds: [5, 6],
        questionType: 'IDENTIFICATION',
        questionCount: 3,
        difficulty: 'MEDIUM',
      });
    });

    expect(
      await screen.findByDisplayValue('What component executes instructions?')
    ).toBeInTheDocument();
    draftSpy.mockRestore();
  });
});
