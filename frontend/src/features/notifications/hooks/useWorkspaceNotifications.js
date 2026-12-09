import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { attemptApi } from '@/features/attempts/api/attemptApi';
import { useAuth } from '@/features/auth';
import { materialApi } from '@/features/materials/api/materialApi';
import { quizApi } from '@/features/quizzes/api/quizApi';
import { roomApi } from '@/features/rooms/api/roomApi';
import { buildRoomNotifications } from '../api/notificationsPreview';

const READ_SYNC_EVENT = 'tarsiq:notifications-read-sync';

function getStorageKey(userId) {
  return `tarsiq:read-notifications:${userId || 'guest'}`;
}

function loadReadIds(storageKey) {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveReadIds(storageKey, ids) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(ids));
    window.dispatchEvent(new CustomEvent(READ_SYNC_EVENT, { detail: { storageKey } }));
  } catch {
    // Ignore storage quota errors
  }
}

export function useWorkspaceNotifications({
  scopedRoom = null,
  scopedAttempts = null,
  scopedMaterials = null,
  scopedQuizzes = null,
  enabled = true,
} = {}) {
  const { user } = useAuth();
  const storageKey = getStorageKey(user?.id || user?.email);
  const [readIds, setReadIds] = useState(() => loadReadIds(storageKey));

  useEffect(() => {
    setReadIds(loadReadIds(storageKey));
  }, [storageKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleSync = (event) => {
      if (!event?.detail?.storageKey || event.detail.storageKey === storageKey) {
        setReadIds(loadReadIds(storageKey));
      }
    };
    window.addEventListener(READ_SYNC_EVENT, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener(READ_SYNC_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, [storageKey]);

  const isScoped = Boolean(scopedRoom?.id);

  const { data: myRoomsData, isLoading: roomsLoading } = useQuery({
    queryKey: ['my-rooms'],
    queryFn: roomApi.getMyRooms,
    enabled: Boolean(enabled && user && !isScoped),
    staleTime: 30_000,
    retry: false,
  });

  const allRooms = useMemo(() => {
    if (isScoped) return [scopedRoom];
    const proctoring = myRoomsData?.proctoring || [];
    const joined = myRoomsData?.joined || [];
    return [...proctoring, ...joined];
  }, [isScoped, myRoomsData, scopedRoom]);

  const quizQueries = useQueries({
    queries: isScoped
      ? []
      : allRooms.map((room) => ({
          queryKey: ['room-quizzes', String(room.id)],
          queryFn: () => quizApi.getRoomQuizzes(room.id),
          staleTime: 30_000,
          retry: false,
        })),
  });

  const materialQueries = useQueries({
    queries: isScoped
      ? []
      : allRooms.map((room) => ({
          queryKey: ['room-materials', String(room.id)],
          queryFn: () => materialApi.getRoomMaterials(room.id),
          staleTime: 30_000,
          retry: false,
        })),
  });

  const attemptQueries = useQueries({
    queries: isScoped
      ? []
      : allRooms.map((room) => ({
          queryKey: ['room-attempts', String(room.id)],
          queryFn: () => attemptApi.getRoomAttempts(room.id),
          staleTime: 30_000,
          retry: false,
        })),
  });

  const rawItems = useMemo(() => {
    if (isScoped) {
      return buildRoomNotifications({
        room: scopedRoom,
        attempts: scopedAttempts || [],
        materials: scopedMaterials || [],
        quizzes: scopedQuizzes || [],
      });
    }

    const merged = [];
    allRooms.forEach((room, idx) => {
      const roomNotifications = buildRoomNotifications({
        room,
        quizzes: quizQueries[idx]?.data || [],
        materials: materialQueries[idx]?.data || [],
        attempts: attemptQueries[idx]?.data || [],
      });
      merged.push(...roomNotifications);
    });

    return merged.sort((a, b) => (b.sortTime || 0) - (a.sortTime || 0));
  }, [
    allRooms,
    attemptQueries,
    isScoped,
    materialQueries,
    quizQueries,
    scopedAttempts,
    scopedMaterials,
    scopedQuizzes,
    scopedRoom,
  ]);

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  const notifications = useMemo(
    () =>
      rawItems.map((item) => ({
        ...item,
        unread: Boolean(item.defaultUnread) && !readSet.has(item.id),
      })),
    [rawItems, readSet]
  );

  const unreadCount = useMemo(
    () => notifications.filter((item) => item.unread).length,
    [notifications]
  );

  const markAsRead = useCallback(
    (id) => {
      setReadIds((prev) => {
        if (prev.includes(id)) return prev;
        const next = [...prev, id];
        saveReadIds(storageKey, next);
        return next;
      });
    },
    [storageKey]
  );

  const markAllAsRead = useCallback(() => {
    const unreadIds = notifications.filter((n) => n.unread).map((n) => n.id);
    if (unreadIds.length === 0) return;
    setReadIds((prev) => {
      const next = Array.from(new Set([...prev, ...unreadIds]));
      saveReadIds(storageKey, next);
      return next;
    });
  }, [notifications, storageKey]);

  const isLoading =
    !isScoped &&
    (roomsLoading ||
      (allRooms.length > 0 &&
        rawItems.length === 0 &&
        (quizQueries.some((q) => q.isLoading) ||
          attemptQueries.some((q) => q.isLoading) ||
          materialQueries.some((q) => q.isLoading))));

  return {
    notifications,
    unreadCount,
    isLoading,
    markAsRead,
    markAllAsRead,
  };
}
