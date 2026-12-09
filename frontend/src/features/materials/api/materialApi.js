import { apiClient, unwrapResponse } from '@/lib/httpClient';

export const materialApi = {
  uploadMaterial: async (roomId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post(`/rooms/${roomId}/materials`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return unwrapResponse(response);
  },
  getRoomMaterials: async (roomId) =>
    unwrapResponse(await apiClient.get(`/rooms/${roomId}/materials`)),
  getMaterialText: async (materialId) =>
    unwrapResponse(await apiClient.get(`/materials/${materialId}/text`)),
  getMaterialFileBlob: async (materialId) =>
    unwrapResponse(
      await apiClient.get(`/materials/${materialId}/file`, { responseType: 'blob' })
    ),
  getMyMaterials: async () => unwrapResponse(await apiClient.get('/materials')),
  getStudyGuides: async (roomId) =>
    unwrapResponse(await apiClient.get(`/rooms/${roomId}/study-guides`)),
  generateStudyGuide: async (roomId, payload = {}) =>
    unwrapResponse(await apiClient.post(`/rooms/${roomId}/study-guide`, payload)),
  editStudyGuideWithAi: async (guideId, instruction) =>
    unwrapResponse(await apiClient.post(`/study-guides/${guideId}/ai-edit`, { instruction })),
  deleteStudyGuide: async (guideId) =>
    unwrapResponse(await apiClient.delete(`/study-guides/${guideId}`)),
  deleteMaterial: async (materialId) =>
    unwrapResponse(await apiClient.delete(`/materials/${materialId}`)),
};
