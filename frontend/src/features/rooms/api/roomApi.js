import { apiClient, unwrapResponse } from '@/lib/httpClient';

async function request(config) {
  return unwrapResponse(await apiClient(config));
}

export const roomApi = {
  getMyRooms: () => request({ method: 'get', url: '/rooms' }),
  createRoom: (payload) => request({ method: 'post', url: '/rooms', data: payload }),
  joinRoom: (joinCode) =>
    request({ method: 'post', url: '/rooms/join', data: { joinCode } }),
  getRoomById: (roomId) => request({ method: 'get', url: `/rooms/${roomId}` }),
  updateRoom: (roomId, payload) =>
    request({ method: 'patch', url: `/rooms/${roomId}`, data: payload }),
  deleteRoom: (roomId) => request({ method: 'delete', url: `/rooms/${roomId}` }),
  leaveRoom: (roomId) => request({ method: 'delete', url: `/rooms/${roomId}/membership` }),
  removeMember: (roomId, userId) =>
    request({ method: 'delete', url: `/rooms/${roomId}/members/${userId}` }),
  restoreMember: (roomId, userId) =>
    request({ method: 'post', url: `/rooms/${roomId}/members/${userId}/restore` }),
};
