import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RegisterPage } from '@/features/auth';
import { ApiError } from '@/lib/httpClient';

const registerMock = vi.fn();

vi.mock('@/features/auth/context/useAuth', () => ({
  useAuth: () => ({
    register: registerMock,
  }),
}));

function renderRegisterPage() {
  return render(
    <MemoryRouter initialEntries={['/register']}>
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-account" element={<div>Verify account</div>} />
        <Route path="/dashboard" element={<div>Rooms dashboard</div>} />
        <Route path="/login" element={<div>Login page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

function fillBaseFields({
  firstName = 'Jane',
  lastName = 'Doe',
  email = 'jane@example.com',
  password = 'password123',
  confirmPassword = 'password123',
} = {}) {
  fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: firstName } });
  fireEvent.change(screen.getByLabelText(/last name/i), { target: { value: lastName } });
  fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: email } });
  fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: password } });
  fireEvent.change(screen.getByLabelText(/confirm password/i), {
    target: { value: confirmPassword },
  });
}

describe('RegisterPage', () => {
  beforeEach(() => {
    registerMock.mockReset();
  });

  it('submits registration details without a global role and navigates to email verification', async () => {
    registerMock.mockResolvedValue({ email: 'jane@example.com' });
    renderRegisterPage();

    expect(screen.queryByRole('combobox', { name: /role/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/teacher/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/student/i)).not.toBeInTheDocument();

    fillBaseFields();
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(registerMock).toHaveBeenCalledWith({
        firstName: 'Jane',
        lastName: 'Doe',
        email: 'jane@example.com',
        password: 'password123',
      });
    });

    expect(await screen.findByText('Verify account')).toBeInTheDocument();
  });

  it('shows an error when passwords do not match', async () => {
    renderRegisterPage();
    fillBaseFields({ confirmPassword: 'different123' });

    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText(/passwords do not match/i)).toBeInTheDocument();
    expect(registerMock).not.toHaveBeenCalled();
  });

  it('enforces password length between 8 characters and 72 UTF-8 bytes', async () => {
    renderRegisterPage();

    fillBaseFields({ password: 'short', confirmPassword: 'short' });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByText(/at least 8 characters/i)).toBeInTheDocument();
    expect(registerMock).not.toHaveBeenCalled();

    const tooLongBytes = '😀'.repeat(19);
    fillBaseFields({ password: tooLongBytes, confirmPassword: tooLongBytes });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByText(/not exceed 72 utf-8 bytes/i)).toBeInTheDocument();
    expect(registerMock).not.toHaveBeenCalled();
  });

  it('requires Terms and Privacy Policy agreement when explicitly unchecked', async () => {
    renderRegisterPage();
    fillBaseFields();

    const termsCheckbox = screen.getByRole('checkbox', {
      name: /i agree to the terms and privacy policy/i,
    });
    expect(termsCheckbox).toBeChecked();
    fireEvent.click(termsCheckbox);
    expect(termsCheckbox).not.toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(
      await screen.findByText(/please agree to the terms and privacy policy to continue/i)
    ).toBeInTheDocument();
    expect(registerMock).not.toHaveBeenCalled();
  });

  it('surfaces backend API errors such as duplicate email conflicts', async () => {
    registerMock.mockRejectedValue(
      new ApiError('Email is already in use', { status: 409 })
    );
    renderRegisterPage();
    fillBaseFields();

    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText('Email is already in use')).toBeInTheDocument();
  });

  it('toggles visibility independently for password and confirm password fields', () => {
    renderRegisterPage();

    const passwordInput = screen.getByLabelText(/^password/i);
    const confirmInput = screen.getByLabelText(/confirm password/i);
    const passwordToggle = screen.getByRole('button', { name: 'Show password' });
    const confirmToggle = screen.getByRole('button', { name: 'Show password confirmation' });

    expect(passwordInput).toHaveAttribute('type', 'password');
    expect(confirmInput).toHaveAttribute('type', 'password');

    fireEvent.click(passwordToggle);
    expect(passwordInput).toHaveAttribute('type', 'text');
    expect(confirmInput).toHaveAttribute('type', 'password');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    fireEvent.click(confirmToggle);
    expect(confirmInput).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password confirmation' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });
});
