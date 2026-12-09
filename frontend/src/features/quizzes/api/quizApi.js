import { apiClient, unwrapResponse } from '@/lib/httpClient';

async function request(config) {
  return unwrapResponse(await apiClient(config));
}

export const quizApi = {
  generateQuiz: (materialId, options = {}) =>
    request({
      method: 'post',
      url: `/materials/${materialId}/generate-quiz`,
      data: options,
    }),
  draftQuestions: (materialId, options = {}) =>
    request({
      method: 'post',
      url: `/materials/${materialId}/draft-questions`,
      data: options,
    }),
  draftRoomQuestions: (roomId, payload) =>
    request({
      method: 'post',
      url: `/rooms/${roomId}/draft-questions`,
      data: payload,
    }),
  checkQuizGrounding: (quizId) =>
    request({
      method: 'post',
      url: `/quizzes/${quizId}/check-grounding`,
    }),
  createManualQuiz: (roomId, payload) =>
    request({
      method: 'post',
      url: `/rooms/${roomId}/quizzes`,
      data: payload,
    }),
  getRoomQuizzes: (roomId) => request({ method: 'get', url: `/rooms/${roomId}/quizzes` }),
  getMyQuizzes: () => request({ method: 'get', url: '/quizzes' }),
  getQuizById: (quizId) => request({ method: 'get', url: `/quizzes/${quizId}` }),
  updateQuiz: (quizId, payload) =>
    request({
      method: 'put',
      url: `/quizzes/${quizId}`,
      data: payload,
    }),
  setPublished: (quizId, published) =>
    request({
      method: 'patch',
      url: `/quizzes/${quizId}/publish`,
      data: { published },
    }),
  updateQuizAccess: (quizId, payload) =>
    request({
      method: 'patch',
      url: `/quizzes/${quizId}/retake`,
      data: payload,
    }),
  deleteQuiz: (quizId) =>
    request({
      method: 'delete',
      url: `/quizzes/${quizId}`,
    }),
};
