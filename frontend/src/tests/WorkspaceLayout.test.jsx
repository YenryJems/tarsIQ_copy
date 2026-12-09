import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import WorkspaceLayout from '@/app/layouts/WorkspaceLayout';
import RoomWorkspaceShell from '@/features/rooms/components/RoomWorkspaceShell';
import ProfileSettingsPage from '@/features/settings/pages/ProfileSettingsPage';

const logoutMock = vi.fn();
let currentUser = {
  id: 1,
  firstName: 'Alex',
  lastName: 'Rivera',
  email: 'alex@example.com',
  role: 'USER',
};

vi.mock('@/features/auth/context/useAuth', () => ({
  useAuth: () => ({
    user: currentUser,
    logout: logoutMock,
  }),
}));

function renderWorkspace(initialPath = '/dashboard') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route element={<WorkspaceLayout />}>
          <Route path="/dashboard" element={<div>Dashboard Content</div>} />
          <Route path="/settings" element={<div>Settings Content</div>} />
          <Route path="/rooms/new" element={<div>Create Room Content</div>} />
          <Route path="/rooms/join" element={<div>Join Room Content</div>} />
          <Route path="/rooms/:roomId" element={<div>Room Content</div>} />
        </Route>
        <Route path="/login" element={<div>Login Page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('WorkspaceLayout', () => {
  beforeEach(() => {
    logoutMock.mockReset();
    logoutMock.mockResolvedValue();
    currentUser = {
      id: 1,
      firstName: 'Alex',
      lastName: 'Rivera',
      email: 'alex@example.com',
      role: 'USER',
    };
  });

  it('renders logo in header, starts collapsed, expands to w-56 on hover, and supports pinning open', () => {
    const { container } = renderWorkspace('/dashboard');
    const header = container.querySelector('header');
    expect(header).toHaveTextContent('tarsIQ');
    expect(screen.getByRole('link', { name: /tarsIQ home/i })).toHaveAttribute('href', '/dashboard');

    const sidebar = container.querySelector('aside');
    expect(sidebar).toHaveClass('w-[72px]');
    expect(screen.queryByRole('link', { name: /help center/i })).not.toBeInTheDocument();

    fireEvent.mouseEnter(sidebar);
    expect(sidebar).toHaveClass('w-56');
    expect(screen.queryByText('Soon')).not.toBeInTheDocument();

    fireEvent.mouseLeave(sidebar);
    expect(sidebar).toHaveClass('w-[72px]');

    const pinButton = screen.getByRole('button', { name: /pin sidebar open/i });
    expect(sidebar).toContainElement(pinButton);
    expect(header).not.toContainElement(pinButton);

    fireEvent.click(pinButton);
    expect(sidebar).toHaveClass('w-56');
    expect(screen.queryByText('Soon')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /collapse sidebar/i }));
    expect(sidebar).toHaveClass('w-[72px]');

    expect(screen.getByText('Personal workspace')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My rooms' })).toHaveAttribute('href', '/dashboard');
    expect(screen.queryByRole('link', { name: 'Account settings' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /account menu/i })).toHaveTextContent('Alex Rivera');
    expect(screen.getByText('Dashboard Content')).toBeInTheDocument();
  });

  it('falls back to user.name for dev preview shape and updates breadcrumb on /settings', () => {
    currentUser = { id: 99, name: 'Demo Preview', email: 'demo@example.com', role: 'USER' };
    renderWorkspace('/settings');
    expect(screen.getByRole('button', { name: /account menu/i })).toHaveTextContent('Demo Preview');
    expect(screen.getByText('Settings Content')).toBeInTheDocument();
  });

  it('toggles Notifications popover and signs out from Account menu', async () => {
    renderWorkspace('/dashboard');

    fireEvent.click(screen.getByRole('button', { name: /^notifications$/i }));
    expect(screen.getByRole('region', { name: 'Notifications' })).toHaveTextContent(
      "You're all caught up"
    );

    fireEvent.click(screen.getByRole('button', { name: /account menu/i }));
    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));

    await waitFor(() => {
      expect(logoutMock).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText('Login Page')).toBeInTheDocument();
  });

  it.each([
    ['/rooms/new', 'Create a room'],
    ['/rooms/join', 'Join a room'],
    ['/rooms/42', 'Room workspace'],
  ])('renders expected top-bar breadcrumb title for %s', (path, expectedTitle) => {
    renderWorkspace(path);
    expect(screen.getByText('Personal workspace')).toBeInTheDocument();
    expect(screen.getByText(expectedTitle)).toBeInTheDocument();
  });

  it('renders logo in RoomWorkspaceShell header and expands sidebar on hover or pin', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/rooms/42']}>
          <RoomWorkspaceShell
            room={{ id: 42, title: 'Algorithms 101', myRole: 'PROCTOR' }}
            activeSection="overview"
            onSelectSection={vi.fn()}
            onSoonSelect={vi.fn()}
          >
            <div>Room Body</div>
          </RoomWorkspaceShell>
        </MemoryRouter>
      </QueryClientProvider>
    );

    const header = container.querySelector('header');
    expect(header).toHaveTextContent('tarsIQ');
    expect(header).toHaveTextContent('Algorithms 101');

    const sidebar = container.querySelector('aside');
    expect(sidebar).toHaveClass('w-[72px]');

    fireEvent.mouseEnter(sidebar);
    expect(sidebar).toHaveClass('w-56');
    expect(screen.getByText('Monitor')).toBeInTheDocument();

    fireEvent.mouseLeave(sidebar);
    expect(sidebar).toHaveClass('w-[72px]');

    fireEvent.click(screen.getByRole('button', { name: /pin sidebar open/i }));
    expect(sidebar).toHaveClass('w-56');
  });

  it('returns to the originating room page and past tab when Account settings is opened from RoomWorkspaceShell', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/rooms/42']}>
          <Routes>
            <Route
              path="/rooms/42"
              element={
                <RoomWorkspaceShell
                  room={{ id: 42, title: 'Algorithms 101', myRole: 'PROCTOR' }}
                  activeSection="review-attempts"
                  onSelectSection={vi.fn()}
                  onSoonSelect={vi.fn()}
                >
                  <div>Algorithms Room Screen</div>
                </RoomWorkspaceShell>
              }
            />
            <Route path="/settings" element={<ProfileSettingsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /account menu/i }));
    fireEvent.click(screen.getByRole('link', { name: /account settings/i }));

    const backButton = await screen.findByRole('button', {
      name: /Back to Algorithms 101 · Results & review/i,
    });
    fireEvent.click(backButton);

    expect(await screen.findByText('Algorithms Room Screen')).toBeInTheDocument();
  });
});
