import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation, useParams } from 'react-router-dom';
import { attemptApi } from '@/features/attempts';
import { materialApi } from '@/features/materials';
import { quizApi } from '@/features/quizzes';
import { roomApi } from '../api/roomApi';

const PROCTOR_ONLY_SECTIONS = new Set([
  'participants',
  'studio',
  'editor',
  'review-attempts',
  'insights',
  'notifications',
  'room-settings',
]);

export function useRoomWorkspace(initialSection = 'overview') {
  const { roomId } = useParams();
  const location = useLocation();
  const restoredSection =
    typeof location.state?.restoreSection === 'string' && location.state.restoreSection.trim()
      ? location.state.restoreSection
      : initialSection;
  const [activeSection, setActiveSection] = useState(restoredSection);
  const [searchQuery, setSearchQuery] = useState('');
  const [soonNotice, setSoonNotice] = useState(null);
  const [preselectedMaterialId, setPreselectedMaterialId] = useState(null);
  const [editingQuizId, setEditingQuizId] = useState(null);
  const [selectedMaterialId, setSelectedMaterialId] = useState(null);

  useEffect(() => {
    setActiveSection(restoredSection);
    setSearchQuery('');
    setSoonNotice(null);
    setPreselectedMaterialId(null);
    setEditingQuizId(null);
    setSelectedMaterialId(null);
  }, [roomId, restoredSection]);

  const {
    data: room,
    isLoading: roomLoading,
    isError: roomIsError,
    error: roomError,
    refetch: refetchRoom,
  } = useQuery({
    queryKey: ['room-detail', roomId],
    queryFn: () => roomApi.getRoomById(roomId),
    enabled: Boolean(roomId),
  });

  const isProctor = room?.myRole === 'PROCTOR';

  const {
    data: quizzes = [],
    isLoading: quizzesLoading,
    error: quizzesError,
    refetch: refetchQuizzes,
  } = useQuery({
    queryKey: ['room-quizzes', roomId],
    queryFn: () => quizApi.getRoomQuizzes(roomId),
    enabled: Boolean(roomId && room),
    refetchOnWindowFocus: true,
    refetchOnMount: 'always',
  });

  const {
    data: materials = [],
    isLoading: materialsLoading,
    error: materialsError,
    refetch: refetchMaterials,
  } = useQuery({
    queryKey: ['room-materials', roomId],
    queryFn: () => materialApi.getRoomMaterials(roomId),
    enabled: Boolean(roomId && room),
  });

  const {
    data: attempts = [],
    isLoading: attemptsLoading,
    error: attemptsError,
    refetch: refetchAttempts,
  } = useQuery({
    queryKey: ['room-attempts', roomId],
    queryFn: () => attemptApi.getRoomAttempts(roomId),
    enabled: Boolean(roomId && room),
    refetchOnWindowFocus: true,
    refetchOnMount: 'always',
  });

  const resolvedSection =
    !isProctor && PROCTOR_ONLY_SECTIONS.has(activeSection) ? 'overview' : activeSection;

  const handleSelectSection = (sectionId) => {
    setSoonNotice(null);
    setActiveSection(sectionId);
  };

  const handleGenerateFromMaterial = (materialId) => {
    setPreselectedMaterialId(materialId);
    setActiveSection('studio');
  };

  const handleOpenEditor = (quizId) => {
    setEditingQuizId(quizId);
    setActiveSection('editor');
  };

  const handleOpenMaterialReader = (materialId) => {
    setSelectedMaterialId(materialId);
    setActiveSection('materials');
  };

  const handleSoonSelect = (label) => {
    setSoonNotice(`${label} will be available in a future update.`);
  };

  return {
    room,
    roomLoading,
    roomIsError,
    roomError,
    refetchRoom,
    isProctor,
    quizzes,
    quizzesLoading,
    quizzesError,
    refetchQuizzes,
    materials,
    materialsLoading,
    materialsError,
    refetchMaterials,
    attempts,
    attemptsLoading,
    attemptsError,
    refetchAttempts,
    resolvedSection,
    searchQuery,
    setSearchQuery,
    soonNotice,
    preselectedMaterialId,
    editingQuizId,
    selectedMaterialId,
    setSelectedMaterialId,
    handleSelectSection,
    handleGenerateFromMaterial,
    handleOpenEditor,
    handleOpenMaterialReader,
    handleSoonSelect,
  };
}
