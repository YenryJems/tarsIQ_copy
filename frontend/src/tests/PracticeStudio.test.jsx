import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { materialApi } from '@/features/materials/api/materialApi';
import ProctorMaterialsTab from '@/features/materials/components/ProctorMaterialsTab';
import TestTakerOptionalPracticeTab from '@/features/rooms/components/TestTakerOptionalPracticeTab';

function renderWithQuery(ui) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('Practice Studio (AI Study Guide)', () => {
  it('generates an AI study guide from selected room materials and supports interactive checklist & self-check answers', async () => {
    const user = userEvent.setup({ delay: null });
    const listSpy = vi.spyOn(materialApi, 'getStudyGuides').mockResolvedValueOnce([]);
    const guideSpy = vi.spyOn(materialApi, 'generateStudyGuide').mockResolvedValueOnce({
      id: 10,
      title: 'Operating Systems Deadlocks Guide',
      overview: 'Deadlocks happen when four Coffman conditions hold simultaneously.',
      keyConcepts: [
        {
          term: 'Circular Wait',
          explanation: 'Each process holds a resource needed by the next process in a cycle.',
        },
      ],
      studyChecklist: ['Review all four Coffman conditions'],
      practicePrompts: [
        {
          question: 'How do you break circular wait?',
          hint: 'Think about numbering resources.',
          answer: 'Impose a strict global ordering on resource acquisition.',
        },
      ],
      sourceMaterials: ['os-week4.pdf'],
      style: 'CONCISE',
      generatedAt: '2026-11-26T14:30:00Z',
      updatedAt: '2026-11-26T14:30:00Z',
    });

    renderWithQuery(
      <TestTakerOptionalPracticeTab
        room={{ id: 7, title: 'CS301 Operating Systems' }}
        materials={[
          { id: 101, originalFilename: 'os-week4.pdf', extractedTextLength: 4200, status: 'COMPLETED' },
        ]}
      />
    );

    expect(screen.getByText('AI Study Guide')).toBeInTheDocument();
    expect(screen.queryByText(/Predicted forgetting curves/i)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/Focus topic/i), 'Deadlocks');
    await user.click(screen.getByRole('button', { name: 'Concise' }));
    await user.click(screen.getByRole('button', { name: /Generate study guide/i }));

    await waitFor(() => {
      expect(guideSpy).toHaveBeenCalledWith(7, {
        materialIds: [101],
        focusTopic: 'Deadlocks',
        style: 'CONCISE',
      });
    });

    expect((await screen.findAllByText('Operating Systems Deadlocks Guide')).length).toBeGreaterThan(0);
    expect(screen.getByText('Circular Wait')).toBeInTheDocument();
    expect(screen.queryByText(/strict global ordering/i)).not.toBeInTheDocument();

    // Reveal self-check answer
    await user.click(screen.getByRole('button', { name: /Reveal answer/i }));
    expect(screen.getByText(/strict global ordering/i)).toBeInTheDocument();

    listSpy.mockRestore();
    guideSpy.mockRestore();
  });

  it('lists saved study guides, edits them with AI, and requires 2-step click to delete', async () => {
    const user = userEvent.setup({ delay: null });
    const listSpy = vi.spyOn(materialApi, 'getStudyGuides').mockResolvedValueOnce([
      {
        id: 21,
        title: 'CPU Scheduling Guide',
        overview: 'Original scheduling overview.',
        keyConcepts: [{ term: 'Round Robin', explanation: 'Time-sliced scheduling.' }],
        studyChecklist: ['Compare SJF and RR'],
        practicePrompts: [],
        sourceMaterials: ['cpu.pdf'],
        style: 'EXAM_PREP',
        generatedAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ]);
    const editSpy = vi.spyOn(materialApi, 'editStudyGuideWithAi').mockResolvedValueOnce({
      id: 21,
      title: 'CPU Scheduling Simplified',
      overview: 'Simpler scheduling overview.',
      keyConcepts: [{ term: 'Round Robin', explanation: 'Equal time slices.' }],
      studyChecklist: ['Compare SJF and RR'],
      practicePrompts: [],
      sourceMaterials: ['cpu.pdf'],
      style: 'EXAM_PREP',
      generatedAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:05:00Z',
    });
    const deleteSpy = vi.spyOn(materialApi, 'deleteStudyGuide').mockResolvedValueOnce(undefined);

    renderWithQuery(
      <TestTakerOptionalPracticeTab
        room={{ id: 7, title: 'CS301 Operating Systems' }}
        materials={[
          { id: 101, originalFilename: 'cpu.pdf', extractedTextLength: 2000, status: 'COMPLETED' },
        ]}
      />
    );

    expect(await screen.findByText(/Saved study guides \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText('Original scheduling overview.')).toBeInTheDocument();

    // Edit with AI
    await user.type(screen.getByLabelText(/Edit study guide with AI/i), 'Simplify explanations');
    await user.click(screen.getByRole('button', { name: /Apply AI edit/i }));

    await waitFor(() => {
      expect(editSpy).toHaveBeenCalledWith(21, 'Simplify explanations');
    });
    expect(await screen.findByText('Simpler scheduling overview.')).toBeInTheDocument();

    // 2-step click delete: 1st click only arms
    await user.click(screen.getByRole('button', { name: /Delete study guide CPU Scheduling Simplified/i }));
    expect(deleteSpy).not.toHaveBeenCalled();

    const confirmBtn = screen.getByRole('button', {
      name: /Confirm permanent delete for CPU Scheduling Simplified/i,
    });
    expect(confirmBtn).toHaveTextContent(/Click again to delete/i);

    // 2nd click permanently deletes
    await user.click(confirmBtn);
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(21);
    });
    expect(screen.queryByText('Simpler scheduling overview.')).not.toBeInTheDocument();

    listSpy.mockRestore();
    editSpy.mockRestore();
    deleteSpy.mockRestore();
  });

  it('shows clean empty state when no room study materials exist yet', async () => {
    const listSpy = vi.spyOn(materialApi, 'getStudyGuides').mockResolvedValueOnce([]);
    renderWithQuery(
      <TestTakerOptionalPracticeTab
        room={{ id: 7, title: 'CS301 Operating Systems' }}
        materials={[]}
      />
    );

    expect(await screen.findByText(/No study materials yet/i)).toBeInTheDocument();
    listSpy.mockRestore();
  });

  it('requires a double button click to delete a room material in ProctorMaterialsTab', async () => {
    const user = userEvent.setup({ delay: null });
    const deleteSpy = vi.spyOn(materialApi, 'deleteMaterial').mockResolvedValueOnce(undefined);

    renderWithQuery(
      <ProctorMaterialsTab
        room={{ id: 7, title: 'CS301 Operating Systems' }}
        materials={[
          {
            id: 55,
            originalFilename: 'diagram.png',
            fileSize: 20480,
            status: 'COMPLETED',
            extractedTextLength: 0,
          },
        ]}
        onGenerateFromMaterial={vi.fn()}
        onOpenStudio={vi.fn()}
      />
    );

    // 1st click arms confirmation without calling API
    await user.click(screen.getByRole('button', { name: /Delete material diagram\.png/i }));
    expect(deleteSpy).not.toHaveBeenCalled();

    const confirmBtn = screen.getByRole('button', {
      name: /Confirm permanent delete for diagram\.png/i,
    });
    expect(confirmBtn).toHaveTextContent(/Click again to delete/i);

    // 2nd click permanently deletes and removes the row
    await user.click(confirmBtn);
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(55);
    });
    expect(screen.queryByText('diagram.png')).not.toBeInTheDocument();

    deleteSpy.mockRestore();
  });
});
