import { ApiError } from '@/lib/httpClient';

// TODO: replace with authApi once backend password-reset and support endpoints are implemented.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function maskEmail(email) {
  const trimmed = String(email || '').trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return trimmed;
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  const visibleCount = local.length <= 2 ? 1 : 2;
  return `${local.slice(0, visibleCount)}***@${domain}`;
}

// TODO: replace with authApi.requestPasswordReset
export async function requestPasswordReset(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized || !EMAIL_PATTERN.test(normalized)) {
    throw new ApiError('Please enter a valid email address.', {
      status: 400,
      fieldErrors: { email: 'Enter a valid email address.' },
    });
  }

  const masked = maskEmail(normalized);
  return {
    ok: true,
    email: normalized,
    maskedEmail: masked,
    expiresInMinutes: 30,
    message: `Reset link sent to ${masked}.`,
  };
}

// TODO: replace with authApi.resetPassword
export async function resetPassword(token, newPassword) {
  const normalizedToken = String(token || '').trim();
  if (!normalizedToken) {
    throw new ApiError('This reset link is missing its token. Request a new link.', {
      status: 400,
    });
  }

  const password = String(newPassword || '');
  if (password.length < 8) {
    throw new ApiError('Password must be at least 8 characters.', {
      status: 400,
      fieldErrors: { password: 'Password must be at least 8 characters.' },
    });
  }
  if (new TextEncoder().encode(password).length > 72) {
    throw new ApiError('Password must not exceed 72 UTF-8 bytes.', {
      status: 400,
      fieldErrors: { password: 'Password must not exceed 72 UTF-8 bytes.' },
    });
  }

  return {
    ok: true,
    message: 'Your password has been updated.',
  };
}

// TODO: replace with authApi / support endpoint
export async function contactSupport() {
  return {
    ok: true,
    supportEmail: 'support@tarsiq.edu',
    message: 'Need help? Contact your room proctor or email support@tarsiq.edu.',
  };
}

export const authMock = {
  maskEmail,
  requestPasswordReset,
  resetPassword,
  contactSupport,
};
