import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomsDashboardPage, roomApi } from '@/features/rooms';
import { ApiError } from '@/lib/httpClient';

vi.mock('@/features/rooms/api/roomApi', () => ({
  roomApi: {
    getMyRooms: vi.fn(),
  },
}));

vi.mock('@/features/auth/context/useAuth', () => ({
  useAuth: () => ({
    user: {
      id: 1,
      firstName: 'Alex',
      lastName: 'Rivera',
      email: 'alex@example.com',
      role: 'USER',
    },
  }),
}));

function renderDashboard(initialEntry = '/dashboard') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/dashboard" element={<RoomsDashboardPage />} />
          <Route path="/rooms/new" element={<div>Create Room Page</div>} />
          <Route path="/rooms/join" element={<div>Join Room Page</div>} />
          <Route path="/rooms/:roomId" element={<div>Room Workspace</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('RoomsDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders LoadingState skeletons while pending and ErrorState with retry on failure', async () => {
    roomApi.getMyRooms.mockImplementationOnce(() => new Promise(() => {}));
    const { container, unmount } = renderDashboard();

    expect(screen.getByRole('status')).toHaveTextContent('Loading your rooms...');
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
    unmount();

    roomApi.getMyRooms
      .mockRejectedValueOnce(new ApiError('Network unavailable', { status: 503 }))
      .mockResolvedValueOnce({ proctoring: [], joined: [] });

    renderDashboard();

    expect(await screen.findByText('Could not load your rooms')).toBeInTheDocument();
    expect(screen.getByText('Network unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByText('Your room is one step away.')
    ).toBeInTheDocument();
  });

  it('renders Frame 31 first-visit empty state and dismissible route notice when user has zero rooms', async () => {
    roomApi.getMyRooms.mockResolvedValueOnce({ proctoring: [], joined: [] });

    renderDashboard({
      pathname: '/dashboard',
      state: { notice: 'Accepted proctor invitation for "Biology certification" (preview mode).' },
    });

    expect(
      await screen.findByText('Your room is one step away.')
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/Accepted proctor invitation/i);

    const mascot = screen.getByTestId('tarsi-mascot');
    expect(mascot.style.width).toBe('88px');

    expect(screen.getByRole('link', { name: /create a room/i })).toHaveAttribute(
      'href',
      '/rooms/new'
    );
    expect(screen.getByRole('link', { name: /join a room/i })).toHaveAttribute(
      'href',
      '/rooms/join'
    );
    expect(screen.getByText('Start as a proctor')).toBeInTheDocument();
    expect(screen.getByText('Continue with an assigned role')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /dismiss notification/i }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('renders Frame 26 unified dashboard with stats, copyable code, safe null joinCode, search, filter tabs, and archive toggle', async () => {
    const writeText = vi.fn().mockResolvedValue();
    Object.assign(navigator, { clipboard: { writeText } });

    roomApi.getMyRooms.mockResolvedValueOnce({
      proctoring: [
        {
          id: 11,
          title: 'Operating Systems Sec A',
          description: 'Kernel scheduling and synchronization',
          joinCode: 'OS101A',
          proctorId: 1,
          proctorName: 'Alex Rivera',
          myRole: 'PROCTOR',
          memberCount: 24,
          createdAt: '2026-11-20T10:00:00Z',
        },
      ],
      joined: [
        {
          id: 22,
          title: 'Cellular Biology 204',
          description: null,
          joinCode: null,
          proctorId: 9,
          proctorName: 'Dr. Elena Santos',
          myRole: 'TEST_TAKER',
          memberCount: 18,
          createdAt: '2026-11-19T10:00:00Z',
        },
      ],
    });

    renderDashboard();

    expect(
      await screen.findByText('Welcome back, Alex · Choose a room to continue')
    ).toBeInTheDocument();

    // Filter toolbar counts
    expect(screen.getByRole('button', { name: /All rooms\s*2/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /As Proctor\s*1/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /As Test Taker\s*1/i })).toBeInTheDocument();

    // Never render "null" for TEST_TAKER joinCode
    expect(screen.getByText('Dr. Elena Santos')).toBeInTheDocument();
    expect(screen.queryByText(/null/i)).not.toBeInTheDocument();

    // Copy join code for PROCTOR
    fireEvent.click(screen.getByRole('button', { name: 'Copy join code OS101A' }));
    expect(writeText).toHaveBeenCalledWith('OS101A');

    // Role filter pills
    fireEvent.click(screen.getByRole('button', { name: /As Test Taker\s*1/i }));
    expect(screen.queryByText('Operating Systems Sec A')).not.toBeInTheDocument();
    expect(screen.getByText('Cellular Biology 204')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /All rooms\s*2/i }));
    expect(screen.getByText('Operating Systems Sec A')).toBeInTheDocument();

    // Search + Clear filters recovery
    const searchInput = screen.getByLabelText('Search your rooms');
    fireEvent.change(searchInput, { target: { value: 'nonexistent-room' } });
    expect(screen.getByText('No matching rooms')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText('Operating Systems Sec A')).toBeInTheDocument();
    expect(screen.getByText('Cellular Biology 204')).toBeInTheDocument();

    // Archive and restore toggle via card overflow menu
    fireEvent.click(screen.getByRole('button', { name: 'Room actions for Operating Systems Sec A' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Archive Operating Systems Sec A' }));
    await waitFor(() => {
      expect(screen.queryByText('Operating Systems Sec A')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Archived\s*1/i }));
    expect(screen.getByText('Operating Systems Sec A')).toBeInTheDocument();
    expect(screen.getAllByText('Archived').length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole('button', { name: 'Room actions for Operating Systems Sec A' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Restore Operating Systems Sec A' }));
    expect(screen.getByText('No matching rooms')).toBeInTheDocument();
  });
});
