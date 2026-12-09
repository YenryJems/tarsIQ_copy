import { apiClient, unwrapResponse } from '@/lib/httpClient';

async function request(config) {
  return unwrapResponse(await apiClient(config));
}

export const attemptApi = {
  getExamProgress: (quizId) =>
    request({
      method: 'get',
      url: `/quizzes/${quizId}/progress`,
    }),
  saveExamProgress: (quizId, payload) =>
    request({
      method: 'put',
      url: `/quizzes/${quizId}/progress`,
      data: payload,
    }),
  submitAttempt: (quizId, payload) =>
    request({
      method: 'post',
      url: `/quizzes/${quizId}/attempts`,
      data: payload,
    }),
  submitMicroDefense: (attemptId, microDefenseId, payload) =>
    request({
      method: 'post',
      url: `/attempts/${attemptId}/micro-defenses/${microDefenseId}`,
      data: payload,
    }),
  getRoomAttempts: (roomId) =>
    request({
      method: 'get',
      url: `/rooms/${roomId}/attempts`,
    }),
  getAttemptById: (attemptId) =>
    request({
      method: 'get',
      url: `/attempts/${attemptId}`,
    }),
  triageAttempt: (attemptId, payload) =>
    request({
      method: 'patch',
      url: `/attempts/${attemptId}/triage`,
      data: payload,
    }),
  reopenAttempt: (attemptId, payload) =>
    request({
      method: 'patch',
      url: `/attempts/${attemptId}/reopen`,
      data: payload,
    }),
  gradeAttemptAnswer: (attemptId, answerId, payload) =>
    request({
      method: 'patch',
      url: `/attempts/${attemptId}/answers/${answerId}/grade`,
      data: payload,
    }),
  deleteAttempt: (attemptId) =>
    request({
      method: 'delete',
      url: `/attempts/${attemptId}`,
    }),
};
