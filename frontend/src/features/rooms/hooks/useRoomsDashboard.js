import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/features/auth';
import { roomApi } from '../api/roomApi';
import { getRoomMetadata, toggleRoomArchive } from '../api/roomsPreview';

export const FILTER_KEYS = {
  ALL: 'ALL',
  PROCTOR: 'PROCTOR',
  TEST_TAKER: 'TEST_TAKER',
  ARCHIVED: 'ARCHIVED',
};

const ARCHIVED_ROOMS_STORAGE_PREFIX = 'tarsiq.archived-rooms';

function getArchiveStorageKey(userId) {
  return `${ARCHIVED_ROOMS_STORAGE_PREFIX}.${userId ?? 'default'}`;
}

function readArchivedIds(userId) {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getArchiveStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeArchivedIds(userId, ids) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getArchiveStorageKey(userId), JSON.stringify(ids));
  } catch {
    // ignore storage quota / private mode errors
  }
}

export function useRoomsDashboard() {
  const { user } = useAuth();
  const location = useLocation();

  const [dismissedNotice, setDismissedNotice] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState(FILTER_KEYS.ALL);
  const [archivedIds, setArchivedIds] = useState(() => readArchivedIds(user?.id));

  useEffect(() => {
    setArchivedIds(readArchivedIds(user?.id));
  }, [user?.id]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['my-rooms'],
    queryFn: roomApi.getMyRooms,
  });

  const routeNotice = location.state?.notice || null;
  const visibleNotice =
    routeNotice && routeNotice !== dismissedNotice ? routeNotice : null;

  const proctoring = useMemo(() => data?.proctoring || [], [data]);
  const joined = useMemo(() => data?.joined || [], [data]);
  const combinedRooms = useMemo(() => [...proctoring, ...joined], [proctoring, joined]);

  const enrichedRooms = useMemo(() => {
    return combinedRooms.map((room) => {
      const isArchived = archivedIds.includes(room.id);
      return {
        room,
        isArchived,
        meta: getRoomMetadata(room, archivedIds),
      };
    });
  }, [combinedRooms, archivedIds]);

  const activeRooms = useMemo(
    () => enrichedRooms.filter((item) => !item.isArchived),
    [enrichedRooms]
  );
  const archivedRooms = useMemo(
    () => enrichedRooms.filter((item) => item.isArchived),
    [enrichedRooms]
  );

  const activeProctorCount = useMemo(
    () => activeRooms.filter((item) => item.room.myRole === 'PROCTOR').length,
    [activeRooms]
  );
  const activeTestTakerCount = useMemo(
    () => activeRooms.filter((item) => item.room.myRole === 'TEST_TAKER').length,
    [activeRooms]
  );

  const filteredRooms = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return enrichedRooms.filter(({ room, isArchived }) => {
      if (activeFilter === FILTER_KEYS.ARCHIVED) {
        if (!isArchived) return false;
      } else {
        if (isArchived) return false;
        if (activeFilter === FILTER_KEYS.PROCTOR && room.myRole !== 'PROCTOR') {
          return false;
        }
        if (activeFilter === FILTER_KEYS.TEST_TAKER && room.myRole !== 'TEST_TAKER') {
          return false;
        }
      }

      if (!query) return true;

      const haystack = [room.title, room.description, room.proctorName, room.joinCode]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [enrichedRooms, activeFilter, searchQuery]);

  const firstName = user?.firstName || user?.name?.trim().split(/\s+/)[0] || 'there';

  const handleToggleArchive = (roomId) => {
    setArchivedIds((current) => {
      const next = toggleRoomArchive(current, roomId);
      writeArchivedIds(user?.id, next);
      return next;
    });
  };

  const resetFilters = () => {
    setSearchQuery('');
    setActiveFilter(FILTER_KEYS.ALL);
  };

  const filterTabs = [
    { key: FILTER_KEYS.ALL, label: 'All rooms', count: activeRooms.length },
    { key: FILTER_KEYS.PROCTOR, label: 'As Proctor', count: activeProctorCount },
    { key: FILTER_KEYS.TEST_TAKER, label: 'As Test Taker', count: activeTestTakerCount },
    { key: FILTER_KEYS.ARCHIVED, label: 'Archived', count: archivedRooms.length },
  ];

  return {
    firstName,
    isLoading,
    isError,
    error,
    refetch,
    proctoring,
    joined,
    enrichedRooms,
    activeRooms,
    archivedRooms,
    filteredRooms,
    filterTabs,
    searchQuery,
    setSearchQuery,
    activeFilter,
    setActiveFilter,
    visibleNotice,
    dismissNotice: () => setDismissedNotice(visibleNotice),
    handleToggleArchive,
    resetFilters,
  };
}
