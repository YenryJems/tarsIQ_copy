import { useMemo, useState } from 'react';
import { ArrowRight, Bell, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import LoadingState from '@/components/ui/LoadingState';
import { useWorkspaceNotifications } from '../hooks/useWorkspaceNotifications';

// ---------- Filter & badge config ----------

const FILTERS = [
  { id: 'ALL', label: 'All' },
  { id: 'UNREAD', label: 'Unread' },
  { id: 'REVIEWS', label: 'Reviews' },
  { id: 'EXAMS', label: 'Exams' },
  { id: 'SYSTEM', label: 'Materials' },
];

const CATEGORY_BADGES = {
  REVIEWS: { label: 'Review', classes: 'bg-amber-50 text-amber-700' },
  EXAMS: { label: 'Exam', classes: 'bg-blue-50 text-blue-600' },
  SYSTEM: { label: 'Material', classes: 'bg-slate-100 text-slate-600' },
};

// ---------- Empty state ----------

function EmptyFeed({ hasAny }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
      <div className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-blue-50 text-blue-600">
        <Bell className="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 className="mt-3.5 text-lg font-semibold text-slate-900">You&apos;re all caught up</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
        {hasAny
          ? 'No notifications match the selected filter.'
          : 'New exam submissions, proctor triage flags, and uploaded study materials will appear here automatically.'}
      </p>
    </div>
  );
}

// ---------- Single notification row ----------

function NotificationRow({ item, isRoomScoped, onMarkAsRead, onSelectSection }) {
  const badge = CATEGORY_BADGES[item.category] || CATEGORY_BADGES.SYSTEM;

  return (
    <article
      className={`flex flex-col justify-between gap-4 px-5 py-4 sm:flex-row sm:items-center sm:px-6 sm:py-5 ${
        item.unread ? 'bg-white' : 'bg-slate-50/45'
      }`}
    >
      <div className="flex min-w-0 items-start gap-3.5">
        <span
          aria-hidden="true"
          className={`mt-2 h-2 w-2 shrink-0 rounded-full ${
            item.unread ? 'bg-blue-600' : 'bg-transparent'
          }`}
        />

        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={`rounded-md px-2 py-0.5 font-semibold ${badge.classes}`}>
              {badge.label}
            </span>
            {!isRoomScoped && item.roomTitle && (
              <span className="font-medium text-slate-600">{item.roomTitle}</span>
            )}
            <span className="text-slate-400">· {item.timestamp}</span>
          </div>

          <h2
            className={`text-base ${
              item.unread ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'
            }`}
          >
            {item.title}
          </h2>
          <p className="text-sm text-slate-500">{item.body}</p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-3 pl-5 sm:pl-0">
        {item.unread && (
          <button
            type="button"
            onClick={() => onMarkAsRead(item.id)}
            className="cursor-pointer text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            Mark read
          </button>
        )}

        {isRoomScoped && onSelectSection && item.targetSection ? (
          <button
            type="button"
            onClick={() => {
              onMarkAsRead(item.id);
              onSelectSection(item.targetSection);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-600 hover:border-blue-300 hover:bg-blue-50"
          >
            <span>{item.actionLabel || 'Open'}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : item.roomId ? (
          <Link
            to={`/rooms/${item.roomId}`}
            state={item.targetSection ? { restoreSection: item.targetSection } : undefined}
            onClick={() => onMarkAsRead(item.id)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-600 no-underline hover:border-blue-300 hover:bg-blue-50"
          >
            <span>{item.actionLabel || 'Open room'}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
    </article>
  );
}

// ---------- Page ----------

export default function NotificationsPage({
  room = null,
  attempts = [],
  materials = [],
  quizzes = [],
  onSelectSection,
}) {
  const [activeFilter, setActiveFilter] = useState('ALL');

  const { notifications, unreadCount, isLoading, markAsRead, markAllAsRead } =
    useWorkspaceNotifications({
      scopedRoom: room,
      scopedAttempts: room ? attempts : null,
      scopedMaterials: room ? materials : null,
      scopedQuizzes: room ? quizzes : null,
    });

  const filterCounts = useMemo(
    () => ({
      ALL: notifications.length,
      UNREAD: unreadCount,
      REVIEWS: notifications.filter((item) => item.category === 'REVIEWS').length,
      EXAMS: notifications.filter((item) => item.category === 'EXAMS').length,
      SYSTEM: notifications.filter((item) => item.category === 'SYSTEM').length,
    }),
    [notifications, unreadCount]
  );

  const filteredItems = useMemo(() => {
    if (activeFilter === 'ALL') return notifications;
    if (activeFilter === 'UNREAD') return notifications.filter((item) => item.unread);
    return notifications.filter((item) => item.category === activeFilter);
  }, [notifications, activeFilter]);

  if (isLoading) return <LoadingState variant="page" message="Loading notifications..." />;

  return (
    <div className="w-full space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Notifications</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {room
              ? `Live exam submissions, triage alerts, and material updates in ${room.title}.`
              : 'Live activity across every room you proctor or join.'}
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllAsRead}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50 sm:self-auto"
          >
            <Check className="h-4 w-4 text-teal-600" aria-hidden="true" />
            <span>Mark all as read</span>
          </button>
        )}
      </header>

      <div
        role="group"
        aria-label="Filter notifications"
        className="flex w-fit max-w-full flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1.5"
      >
        {FILTERS.map((tab) => {
          const isActive = activeFilter === tab.id;
          const count = filterCounts[tab.id] || 0;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => setActiveFilter(tab.id)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                isActive
                  ? 'bg-white text-blue-600 shadow-xs'
                  : 'text-slate-500 hover:bg-white/70 hover:text-slate-900'
              }`}
            >
              <span>{tab.label}</span>
              {count > 0 && (
                <span className="rounded-md bg-slate-200 px-1.5 py-0.5 text-xs font-semibold text-slate-600 tabular-nums">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {filteredItems.length === 0 ? (
        <EmptyFeed hasAny={notifications.length > 0} />
      ) : (
        <section className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {filteredItems.map((item) => (
            <NotificationRow
              key={item.id}
              item={item}
              isRoomScoped={Boolean(room)}
              onMarkAsRead={markAsRead}
              onSelectSection={onSelectSection}
            />
          ))}
        </section>
      )}
    </div>
  );
}
