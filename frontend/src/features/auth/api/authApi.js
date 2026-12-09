import { apiClient, unwrapResponse } from '@/lib/httpClient';

async function request(config) {
  return unwrapResponse(await apiClient(config));
}

export const authApi = {
  login: (credentials) =>
    request({ method: 'post', url: '/auth/login', data: credentials }),
  register: (details) =>
    request({ method: 'post', url: '/auth/register', data: details }),
  verifyEmail: (token) =>
    request({ method: 'post', url: '/auth/verify-email', data: { token } }),
  resendVerification: (email) =>
    request({ method: 'post', url: '/auth/resend-verification', data: { email } }),
  currentUser: () => request({ method: 'get', url: '/auth/me' }),
  logout: () => request({ method: 'post', url: '/auth/logout' }),
  requestPasswordReset: (email) =>
    request({
      method: 'post',
      url: '/auth/forgot-password',
      data: { email },
    }),
  resetPassword: (token, password) =>
    request({
      method: 'post',
      url: '/auth/reset-password',
      data: { token, newPassword: password },
    }),
  updateProfile: (payload) =>
    request({
      method: 'put',
      url: '/auth/profile',
      data: payload,
    }),
  confirmProfileChange: (token) =>
    request({
      method: 'post',
      url: '/auth/confirm-profile-change',
      data: { token },
    }),
  changePassword: (payload) =>
    request({
      method: 'post',
      url: '/auth/change-password',
      data: payload,
    }),
};
