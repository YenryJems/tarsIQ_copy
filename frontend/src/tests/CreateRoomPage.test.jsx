import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateRoomPage, roomApi } from '@/features/rooms';
import { ApiError } from '@/lib/httpClient';

vi.mock('@/features/rooms/api/roomApi', () => ({
  roomApi: {
    createRoom: vi.fn(),
  },
}));

function renderCreateRoom() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/rooms/new']}>
        <Routes>
          <Route path="/rooms/new" element={<CreateRoomPage />} />
          <Route path="/rooms/:roomId" element={<div>Created Room Workspace</div>} />
          <Route path="/dashboard" element={<div>Dashboard</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );

  return { invalidateSpy };
}

describe('CreateRoomPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates blank title client-side before calling roomApi.createRoom', async () => {
    renderCreateRoom();

    expect(screen.getByRole('heading', { name: 'Create a room' })).toBeInTheDocument();
    expect(screen.getByText('Your room, ready in minutes.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /create room as proctor/i }));

    expect(await screen.findByText('Room title is required.')).toBeInTheDocument();
    expect(roomApi.createRoom).not.toHaveBeenCalled();
  });

  it('submits trimmed title/description, invalidates my-rooms, and navigates to /rooms/:roomId', async () => {
    roomApi.createRoom.mockResolvedValueOnce({
      id: 77,
      title: 'Distributed Systems',
      description: 'Midterm evaluation room',
      myRole: 'PROCTOR',
    });

    const { invalidateSpy } = renderCreateRoom();

    fireEvent.change(screen.getByLabelText(/room name/i), {
      target: { value: '  Distributed Systems  ' },
    });
    fireEvent.change(screen.getByLabelText(/description \(optional\)/i), {
      target: { value: '  Midterm evaluation room  ' },
    });

    fireEvent.click(screen.getByRole('button', { name: /create room as proctor/i }));

    await waitFor(() => {
      expect(roomApi.createRoom).toHaveBeenCalledWith({
        title: 'Distributed Systems',
        description: 'Midterm evaluation room',
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['my-rooms'] });
    expect(await screen.findByText('Created Room Workspace')).toBeInTheDocument();
  });

  it('surfaces backend 400 validation fieldErrors via toApiError', async () => {
    roomApi.createRoom.mockRejectedValueOnce(
      new ApiError('Request validation failed for one or more fields', {
        status: 400,
        fieldErrors: { title: 'Room title must not exceed 255 characters' },
      })
    );

    renderCreateRoom();

    fireEvent.change(screen.getByLabelText(/room name/i), {
      target: { value: 'Valid looking title' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create room as proctor/i }));

    expect(
      await screen.findByText('Room title must not exceed 255 characters')
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Request validation failed for one or more fields'
    );
  });

  it('renders built-in safeguards as informational summary without unpersisted toggle controls', () => {
    renderCreateRoom();

    expect(screen.getByText('Built-in exam safeguards')).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });
});
