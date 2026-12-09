import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  JoinRoomPage,
  roomApi,
} from '@/features/rooms';
import { ApiError } from '@/lib/httpClient';

vi.mock('@/features/rooms/api/roomApi', () => ({
  roomApi: {
    joinRoom: vi.fn(),
  },
}));

let mockUserEmail = 'alex@example.com';

vi.mock('@/features/auth/context/useAuth', () => ({
  useAuth: () => ({
    user: {
      id: 1,
      firstName: 'Alex',
      lastName: 'Rivera',
      email: mockUserEmail,
      role: 'USER',
    },
  }),
}));

function DashboardNoticeProbe() {
  const location = useLocation();
  return (
    <div>
      <span>Dashboard</span>
      {location.state?.notice ? <span role="status">{location.state.notice}</span> : null}
    </div>
  );
}

function renderRoutes(initialEntry) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

  const utils = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/rooms/join" element={<JoinRoomPage />} />
          <Route path="/rooms/:roomId" element={<div>Joined Room Workspace</div>} />
          <Route path="/dashboard" element={<DashboardNoticeProbe />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );

  return { invalidateSpy, ...utils };
}

describe('JoinRoomPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserEmail = 'alex@example.com';
  });

  it('extracts join code from pasted invite URL and submits extracted code directly to roomApi.joinRoom', async () => {
    roomApi.joinRoom.mockResolvedValueOnce({ id: 55, title: 'Biology 204', myRole: 'TEST_TAKER' });
    const { invalidateSpy } = renderRoutes('/rooms/join');

    fireEvent.change(screen.getByLabelText(/room code or invitation link/i), {
      target: { value: 'https://tarsiq.app/rooms/join?code=k7p9xq' },
    });
    expect(screen.getByText('K7P9XQ')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /join as test taker/i }));

    await waitFor(() => {
      expect(roomApi.joinRoom).toHaveBeenCalledWith('K7P9XQ');
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['my-rooms'] });
    expect(await screen.findByText('Joined Room Workspace')).toBeInTheDocument();
  });

  it('supports ?code= search param for live backend rooms and pre-populates room preview', async () => {
    roomApi.joinRoom.mockResolvedValueOnce({ id: 88, title: 'Live Room', myRole: 'TEST_TAKER' });
    renderRoutes('/rooms/join?code=XYZ999');

    expect(await screen.findByText('Ready to join room XYZ999')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /join as test taker/i }));

    await waitFor(() => {
      expect(roomApi.joinRoom).toHaveBeenCalledWith('XYZ999');
    });
    expect(await screen.findByText('Joined Room Workspace')).toBeInTheDocument();
  });

  it('renders invalid invitation state for ?code=EXPIRED and recovers on reset', async () => {
    renderRoutes('/rooms/join?code=EXPIRED');

    expect(await screen.findByRole('alert')).toHaveTextContent("This invitation can't be used.");
    expect(screen.getByText('No access granted')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to my rooms/i })).toHaveAttribute(
      'href',
      '/dashboard'
    );

    fireEvent.click(screen.getByRole('button', { name: /check another invitation/i }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/room code or invitation link/i)).toHaveValue('EXPIRED');
  });

  it.each([
    [404, "Room not found with joinCode: 'NOPE99'"],
    [400, 'You are already the proctor of this room'],
    [409, 'You have already joined this room'],
  ])('renders Frame 30 invalid state when joinRoom returns %s', async (status, message) => {
    roomApi.joinRoom.mockRejectedValueOnce(new ApiError(message, { status }));
    renderRoutes('/rooms/join');

    fireEvent.change(screen.getByLabelText(/room code or invitation link/i), {
      target: { value: 'NOPE99' },
    });
    fireEvent.click(screen.getByRole('button', { name: /join as test taker/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("This invitation can't be used.");
    expect(alert).toHaveTextContent(message);
  });
});
