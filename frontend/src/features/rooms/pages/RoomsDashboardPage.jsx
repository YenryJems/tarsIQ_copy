import { createElement, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, GraduationCap, LayoutGrid, Plus, Search, Shield } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toApiError } from '@/lib/httpClient';
import TarsiMascot from '@/components/brand/TarsiMascot';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import EmptyState from '@/components/ui/EmptyState';
import ErrorState from '@/components/ui/ErrorState';
import LoadingState from '@/components/ui/LoadingState';
import { ToastNotice } from '@/components/ui/ToastNotification';
import { roomApi } from '../api/roomApi';
import RoomCard from '../components/RoomCard';
import { FILTER_KEYS, useRoomsDashboard } from '../hooks/useRoomsDashboard';

// ---------- Config & cache helpers ----------

const FILTER_ICONS = {
  [FILTER_KEYS.ALL]: { icon: LayoutGrid, color: 'text-blue-600' },
  [FILTER_KEYS.PROCTOR]: { icon: Shield, color: 'text-blue-600' },
  [FILTER_KEYS.TEST_TAKER]: { icon: GraduationCap, color: 'text-teal-600' },
};

const ROOM_QUERY_KEYS = [
  'room-detail',
  'room-quizzes',
  'room-materials',
  'room-attempts',
  'room-attempts-insights',
  'room-attempts-performance',
];

function clearRoomCache(queryClient, roomId) {
  queryClient.removeQueries({
    predicate: ({ queryKey }) =>
      ROOM_QUERY_KEYS.includes(queryKey[0]) && [roomId, String(roomId)].includes(queryKey[1]),
  });
  queryClient.invalidateQueries({ queryKey: ['my-rooms'] });
}

// ---------- First-visit empty state ----------

function EmptyRoomsOnboarding() {
  return (
    <>
      <section
        aria-labelledby="empty-rooms-heading"
        className="flex flex-col items-center gap-5 rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 via-white to-white p-6 text-center shadow-sm sm:flex-row sm:gap-6 sm:p-8 sm:text-left"
      >
        <TarsiMascot
          size={88}
          decorative={false}
          alt="Tarsi welcoming you to your rooms"
          className="rounded-full bg-white/80 p-1.5"
        />
        <div className="max-w-2xl">
          <p className="mb-1 text-xs font-bold tracking-wider text-blue-600 uppercase">
            YOUR NEXT STEP
          </p>
          <h2 id="empty-rooms-heading" className="text-2xl font-bold text-slate-900">
            Your room is one step away.
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Create a room to host assessments, or join one with a room code or invitation.
          </p>
        </div>
      </section>

      <section aria-label="Choose how to get started" className="grid gap-4 sm:grid-cols-2">
        <Link
          to="/rooms/new"
          className="group rounded-2xl border border-slate-200 bg-white p-6 no-underline shadow-sm transition hover:border-blue-200 hover:shadow-md"
        >
          <span className="flex items-center justify-between gap-3">
            <span className="text-base font-semibold text-slate-900">Create a room</span>
            <ArrowRight
              className="h-4 w-4 text-blue-600 transition-transform group-hover:translate-x-1"
              aria-hidden="true"
            />
          </span>
          <span className="mt-1.5 block text-sm text-slate-500">
            Set up assessments, invite participants, and manage exam progress.
          </span>
          <span className="mt-4 block text-xs font-semibold text-blue-600">Start as a proctor</span>
        </Link>

        <Link
          to="/rooms/join"
          className="group rounded-2xl border border-slate-200 bg-white p-6 no-underline shadow-sm transition hover:border-teal-200 hover:shadow-md"
        >
          <span className="flex items-center justify-between gap-3">
            <span className="text-base font-semibold text-slate-900">Join a room</span>
            <ArrowRight
              className="h-4 w-4 text-teal-600 transition-transform group-hover:translate-x-1"
              aria-hidden="true"
            />
          </span>
          <span className="mt-1.5 block text-sm text-slate-500">
            Enter a room code or open an invitation to join an assessment.
          </span>
          <span className="mt-4 block text-xs font-semibold text-teal-600">
            Continue with an assigned role
          </span>
        </Link>
      </section>
    </>
  );
}

// ---------- Filter tabs & search bar ----------

function RoomsToolbar({ filterTabs, activeFilter, onSelectFilter, searchQuery, onSearchChange }) {
  return (
    <section
      aria-label="Room summary and filters"
      className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between"
    >
      <div
        role="group"
        aria-label="Filter rooms by role or status"
        className="flex w-fit max-w-full flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1.5"
      >
        {filterTabs.map(({ key, label, count }) => {
          const selected = activeFilter === key;
          const iconConfig = FILTER_ICONS[key];
          const isArchivedTab = key === FILTER_KEYS.ARCHIVED;

          return (
            <button
              key={key}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelectFilter(key)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
                selected
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:bg-white/70 hover:text-slate-900'
              }`}
            >
              {iconConfig &&
                createElement(iconConfig.icon, {
                  className: `h-4 w-4 shrink-0 ${iconConfig.color}`,
                  'aria-hidden': 'true',
                })}
              <span className={!isArchivedTab && selected ? 'text-blue-600' : undefined}>
                {label}
              </span>
              {(!isArchivedTab || count > 0) && (
                <span className="rounded-md bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600 tabular-nums">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="relative w-full lg:w-96">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          id="room-search"
          aria-label="Search your rooms"
          type="search"
          value={searchQuery}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search by room name or code..."
          className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus:border-blue-600 focus:ring-2 focus:ring-blue-50"
        />
      </div>
    </section>
  );
}

// ---------- Page ----------

export default function RoomsDashboardPage() {
  const queryClient = useQueryClient();
  const [roomToDelete, setRoomToDelete] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  const [roomToLeave, setRoomToLeave] = useState(null);
  const [leaveError, setLeaveError] = useState(null);

  const {
    firstName,
    isLoading,
    isError,
    error,
    refetch,
    proctoring,
    joined,
    filteredRooms,
    filterTabs,
    searchQuery,
    setSearchQuery,
    activeFilter,
    setActiveFilter,
    visibleNotice,
    dismissNotice,
    handleToggleArchive,
    resetFilters,
  } = useRoomsDashboard();

  const deleteRoomMutation = useMutation({
    mutationFn: roomApi.deleteRoom,
    onSuccess: (_, roomId) => {
      setRoomToDelete(null);
      setDeleteError(null);
      queryClient.setQueryData(['my-rooms'], (current) => {
        if (!current) return current;
        const keep = (room) => String(room.id) !== String(roomId);
        return {
          ...current,
          proctoring: (current.proctoring || []).filter(keep),
          joined: (current.joined || []).filter(keep),
        };
      });
      clearRoomCache(queryClient, roomId);
    },
    onError: (err) => setDeleteError(toApiError(err).message),
  });

  const leaveRoomMutation = useMutation({
    mutationFn: roomApi.leaveRoom,
    onSuccess: (_, roomId) => {
      setRoomToLeave(null);
      setLeaveError(null);
      queryClient.setQueryData(['my-rooms'], (current) =>
        current
          ? {
              ...current,
              joined: (current.joined || []).filter((room) => String(room.id) !== String(roomId)),
            }
          : current
      );
      clearRoomCache(queryClient, roomId);
    },
    onError: (err) => setLeaveError(toApiError(err).message),
  });

  if (isLoading) return <LoadingState variant="page" message="Loading your rooms..." />;

  if (isError) {
    return (
      <ErrorState
        title="Could not load your rooms"
        message={toApiError(error).message}
        actionLabel="Try again"
        onAction={refetch}
      />
    );
  }

  const hasRooms = proctoring.length > 0 || joined.length > 0;

  return (
    <div className="space-y-6">
      <ToastNotice
        message={visibleNotice}
        type="success"
        triggerKey={visibleNotice}
        onDismiss={dismissNotice}
      />

      <ConfirmDialog
        open={Boolean(roomToDelete)}
        title={`Delete ${roomToDelete?.title || 'this room'}?`}
        message={
          deleteError
            ? `This permanently deletes the room, its materials, exams, attempts, and memberships. ${deleteError}`
            : 'This permanently deletes the room, its materials, exams, attempts, and memberships. This action cannot be undone.'
        }
        confirmLabel="Delete room"
        tone="danger"
        loading={deleteRoomMutation.isPending}
        onClose={() => {
          setRoomToDelete(null);
          setDeleteError(null);
        }}
        onConfirm={() => {
          if (!roomToDelete) return;
          setDeleteError(null);
          deleteRoomMutation.mutate(roomToDelete.id);
        }}
      />

      <ConfirmDialog
        open={Boolean(roomToLeave)}
        title={`Leave ${roomToLeave?.title || 'this room'}?`}
        message={`${leaveError ? `${leaveError} ` : ''}You will lose access to this room, but your exam history will be kept. You can rejoin with the room code unless the proctor has removed your access.`}
        confirmLabel="Leave room"
        tone="danger"
        loading={leaveRoomMutation.isPending}
        onClose={() => {
          setRoomToLeave(null);
          setLeaveError(null);
        }}
        onConfirm={() => {
          if (!roomToLeave) return;
          setLeaveError(null);
          leaveRoomMutation.mutate(roomToLeave.id);
        }}
      />

      {/* Page header */}
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">My rooms</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {hasRooms
              ? `Welcome back, ${firstName} · Choose a room to continue`
              : 'Create a room to proctor, or join a room to get started.'}
          </p>
        </div>

        {hasRooms && (
          <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto">
            <Link
              to="/rooms/join"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 no-underline hover:bg-slate-50"
            >
              Join a room
            </Link>
            <Link
              to="/rooms/new"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white no-underline hover:bg-blue-900"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="sm:hidden">Create</span>
              <span className="hidden sm:inline">Create a room</span>
            </Link>
          </div>
        )}
      </header>

      {/* Body */}
      {!hasRooms ? (
        <EmptyRoomsOnboarding />
      ) : (
        <>
          <RoomsToolbar
            filterTabs={filterTabs}
            activeFilter={activeFilter}
            onSelectFilter={setActiveFilter}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
          />

          <section aria-labelledby="room-library-heading" className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="room-library-heading"
                className="text-xs font-bold tracking-wider text-slate-500 uppercase"
              >
                {activeFilter === FILTER_KEYS.ARCHIVED ? 'Archived rooms' : 'Your rooms'}
              </h2>
              <p className="text-sm font-medium text-slate-500">
                {filteredRooms.length} {filteredRooms.length === 1 ? 'room' : 'rooms'}
              </p>
            </div>

            {filteredRooms.length > 0 ? (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {filteredRooms.map(({ room, meta, isArchived }) => (
                  <RoomCard
                    key={room.id}
                    room={room}
                    meta={meta}
                    isArchived={isArchived}
                    onToggleArchive={handleToggleArchive}
                    onDelete={(targetRoom) => {
                      setDeleteError(null);
                      setRoomToDelete(targetRoom);
                    }}
                    onLeave={(targetRoom) => {
                      setLeaveError(null);
                      setRoomToLeave(targetRoom);
                    }}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                title="No matching rooms"
                message={
                  activeFilter === FILTER_KEYS.ARCHIVED
                    ? 'You have no archived rooms right now.'
                    : 'No rooms match your current search or filter.'
                }
                actionLabel="Clear filters"
                onAction={resetFilters}
              />
            )}
          </section>
        </>
      )}
    </div>
  );
}
