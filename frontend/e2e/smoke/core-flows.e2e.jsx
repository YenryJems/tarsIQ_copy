import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createRoomViaUi,
  joinRoomViaUi,
  signInViaUi,
} from '../helpers/domActions';
import { createMockBackend } from '../helpers/mockBackend';
import { renderApp, resetAppEnvironment } from '../helpers/renderApp';

describe('tarsIQ Core E2E Smoke Flows', () => {
  let backend;

  beforeEach(() => {
    resetAppEnvironment();
  });

  afterEach(() => {
    backend?.uninstall();
    backend = null;
    resetAppEnvironment();
  });

  it('renders landing page at /, signs in at /login, and loads Rooms Dashboard', async () => {
    backend = createMockBackend({
      users: [
        {
          id: 1,
          firstName: 'Ada',
          lastName: 'Lovelace',
          email: 'ada@tarsiq.edu',
          password: 'Password123!',
        },
      ],
      rooms: [
        {
          id: 10,
          proctorId: 1,
          title: 'Operating Systems Sec A',
          description: 'Concurrency and scheduling',
          joinCode: 'OS101A',
        },
      ],
    });

    const { user } = renderApp({ route: '/' });
    expect(await screen.findByRole('heading', { name: /Smarter quizzes\./i })).toBeInTheDocument();

    await user.click(screen.getAllByRole('link', { name: /sign in/i })[0]);
    expect(
      await screen.findByRole('heading', { name: /good to see you again/i })
    ).toBeInTheDocument();

    await signInViaUi(user, { email: 'ada@tarsiq.edu', password: 'Password123!' });

    expect(await screen.findByText('Operating Systems Sec A')).toBeInTheDocument();
  });

  it('preserves query string (?code=...) across login redirect for protected routes', async () => {
    backend = createMockBackend({
      users: [
        {
          id: 2,
          firstName: 'Alan',
          lastName: 'Turing',
          email: 'alan@tarsiq.edu',
          password: 'Password123!',
        },
      ],
    });

    const { user } = renderApp({ route: '/rooms/join?code=ABC123' });
    expect(
      await screen.findByRole('heading', { name: /good to see you again/i })
    ).toBeInTheDocument();

    await signInViaUi(user, { email: 'alan@tarsiq.edu', password: 'Password123!' });

    expect(await screen.findByText(/Ready to join room ABC123/i)).toBeInTheDocument();
  });

  it('allows a Proctor to create a room and opens the Room Workspace', async () => {
    backend = createMockBackend({
      users: [
        {
          id: 1,
          firstName: 'Grace',
          lastName: 'Hopper',
          email: 'grace@tarsiq.edu',
          password: 'Password123!',
        },
      ],
      authenticatedUserId: 1,
    });

    const { user } = renderApp({ route: '/dashboard' });
    await screen.findByText(/Your room is one step away\./i);

    await createRoomViaUi(user, {
      title: 'Compiler Design 401',
      description: 'Lexing, parsing, and code generation',
    });

    await waitFor(() => {
      expect(window.location.pathname).toMatch(/^\/rooms\/\d+$/);
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Compiler Design 401' })
    ).toBeInTheDocument();
  });

  it('allows a Test Taker to join a room via join code', async () => {
    backend = createMockBackend({
      users: [
        {
          id: 1,
          firstName: 'Ada',
          lastName: 'Lovelace',
          email: 'ada@tarsiq.edu',
          password: 'Password123!',
        },
        {
          id: 2,
          firstName: 'Alan',
          lastName: 'Turing',
          email: 'alan@tarsiq.edu',
          password: 'Password123!',
        },
      ],
      rooms: [
        {
          id: 20,
          proctorId: 1,
          title: 'Algorithms 201',
          joinCode: 'ALG201',
        },
      ],
      authenticatedUserId: 2,
    });

    const { user } = renderApp({ route: '/dashboard' });
    await screen.findByText(/Your room is one step away\./i);

    await joinRoomViaUi(user, 'ALG201');

    await waitFor(() => {
      expect(window.location.pathname).toBe('/rooms/20');
    });
    expect(await screen.findByText('Algorithms 201')).toBeInTheDocument();
  });

  it('enforces exam consent gate before starting a published assessment', async () => {
    backend = createMockBackend({
      users: [
        {
          id: 1,
          firstName: 'Ada',
          lastName: 'Lovelace',
          email: 'ada@tarsiq.edu',
          password: 'Password123!',
        },
        {
          id: 2,
          firstName: 'Alan',
          lastName: 'Turing',
          email: 'alan@tarsiq.edu',
          password: 'Password123!',
        },
      ],
      rooms: [
        {
          id: 30,
          proctorId: 1,
          title: 'OS 101',
        },
      ],
      roomMembers: [{ roomId: 30, userId: 2 }],
      quizzes: [
        {
          id: 300,
          roomId: 30,
          title: 'Midterm Assessment',
          published: true,
          timeLimitMinutes: 15,
          groundingMode: 'GROUNDED',
          questions: [
            {
              id: 3001,
              questionOrder: 1,
              questionType: 'MULTIPLE_CHOICE',
              questionText: 'What is a mutex?',
              optionA: 'Mutual exclusion lock',
              optionB: 'Disk sector',
              optionC: 'Network packet',
              optionD: 'Cache line',
              correctOption: 'A',
            },
          ],
        },
      ],
      authenticatedUserId: 2,
    });

    const { user } = renderApp({ route: '/rooms/30/exams/300/consent' });

    expect(await screen.findByRole('heading', { name: /Before you begin/i })).toBeInTheDocument();
    const startButton = screen.getByRole('button', { name: /Agree & start exam/i });
    expect(startButton).toBeDisabled();

    await user.click(screen.getByLabelText(/I understand the exam rules/i));
    expect(startButton).toBeEnabled();

    await user.click(startButton);
    await waitFor(() => {
      expect(window.location.pathname).toBe('/rooms/30/exams/300/take');
    });
  });
});
