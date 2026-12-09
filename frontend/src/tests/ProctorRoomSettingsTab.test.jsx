import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ProctorRoomSettingsTab from '@/features/rooms/components/ProctorRoomSettingsTab';
import { roomApi } from '@/features/rooms/api/roomApi';

function renderWithQuery(ui) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('ProctorRoomSettingsTab', () => {
  it('saves updated room title and description via PATCH /rooms/:id', async () => {
    const user = userEvent.setup();
    const updateSpy = vi.spyOn(roomApi, 'updateRoom').mockResolvedValueOnce({
      id: 7,
      title: 'Updated Algorithms',
      description: 'Updated midterm review',
      joinCode: 'ABC123',
    });

    renderWithQuery(
      <ProctorRoomSettingsTab
        room={{
          id: 7,
          title: 'Algorithms 101',
          description: 'Old description',
          joinCode: 'ABC123',
        }}
      />
    );

    const titleInput = screen.getByLabelText(/Room title/i);
    const descInput = screen.getByLabelText(/Room description/i);

    await user.clear(titleInput);
    await user.type(titleInput, 'Updated Algorithms');
    await user.clear(descInput);
    await user.type(descInput, 'Updated midterm review');
    await user.click(screen.getByRole('button', { name: /Save room settings/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(7, {
        title: 'Updated Algorithms',
        description: 'Updated midterm review',
      });
    });
    expect(await screen.findByText('Room settings updated and saved.')).toBeInTheDocument();

    updateSpy.mockRestore();
  });

  it('shows the backend error instead of a fake placeholder message when saving fails', async () => {
    const user = userEvent.setup();
    const updateSpy = vi
      .spyOn(roomApi, 'updateRoom')
      .mockRejectedValueOnce(new Error('Only the room proctor can update room settings'));

    renderWithQuery(
      <ProctorRoomSettingsTab
        room={{
          id: 7,
          title: 'Algorithms 101',
          description: '',
          joinCode: 'ABC123',
        }}
      />
    );

    await user.click(screen.getByRole('button', { name: /Save room settings/i }));

    expect(
      await screen.findByText('Only the room proctor can update room settings')
    ).toBeInTheDocument();
    expect(screen.queryByText(/placeholder preview/i)).not.toBeInTheDocument();

    updateSpy.mockRestore();
  });
});
