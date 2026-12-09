import { useContext } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useWorkspaceNotifications } from '../hooks/useWorkspaceNotifications';

// ---------- Popover panel ----------

function NotificationDropdownPanel({
  recentItems,
  unreadCount,
  onMarkAsRead,
  onMarkAllAsRead,
  onClose,
}) {
  return (
    <div
      role="region"
      aria-label="Notifications"
      className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg sm:w-96"
    >
      {recentItems.length === 0 ? (
        <div className="p-4">
          <p className="text-sm font-semibold text-slate-900">You&apos;re all caught up</p>
          <p className="mt-1 text-xs text-slate-500">
            Room activity, exam submissions, and triage alerts appear here automatically.
          </p>
          <Link
            to="/notifications"
            onClick={onClose}
            className="mt-3 inline-flex items-center text-xs font-semibold text-blue-600 no-underline hover:underline"
          >
            View all notifications →
          </Link>
        </div>
      ) : (
        <div>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <span className="text-xs font-semibold text-slate-900">
              Notifications
              {unreadCount > 0 && (
                <span className="ml-1.5 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-600">
                  {unreadCount} new
                </span>
              )}
            </span>
            {unreadCount > 0 && onMarkAllAsRead && (
              <button
                type="button"
                onClick={onMarkAllAsRead}
                className="cursor-pointer text-xs font-semibold text-blue-600 hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {recentItems.map((item) => (
              <Link
                key={item.id}
                to={item.roomId ? `/rooms/${item.roomId}` : '/notifications'}
                state={item.targetSection ? { restoreSection: item.targetSection } : undefined}
                onClick={() => {
                  onMarkAsRead?.(item.id);
                  onClose();
                }}
                className={`flex items-start gap-2.5 px-4 py-3 no-underline hover:bg-slate-50 ${
                  item.unread ? 'bg-white' : 'bg-slate-50/40'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    item.unread ? 'bg-blue-600' : 'bg-transparent'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-900">{item.title}</p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{item.body}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {item.roomTitle} · {item.timestamp}
                  </p>
                </div>
              </Link>
            ))}
          </div>

          <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-center">
            <Link
              to="/notifications"
              onClick={onClose}
              className="text-xs font-semibold text-blue-600 no-underline hover:underline"
            >
              View all notifications →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Bell trigger ----------

function NotificationBellView({
  open,
  onToggle,
  onClose,
  containerRef,
  notifications = [],
  unreadCount = 0,
  onMarkAsRead,
  onMarkAllAsRead,
}) {
  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        aria-label="Notifications"
        aria-expanded={open}
        onClick={onToggle}
        className="relative grid h-10 w-10 cursor-pointer place-items-center rounded-xl text-slate-500 hover:bg-slate-50 hover:text-slate-900"
      >
        <Bell className="h-5 w-5 shrink-0" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <NotificationDropdownPanel
          recentItems={notifications.slice(0, 4)}
          unreadCount={unreadCount}
          onMarkAsRead={onMarkAsRead}
          onMarkAllAsRead={onMarkAllAsRead}
          onClose={onClose}
        />
      )}
    </div>
  );
}

// ---------- Connected wrapper ----------

function ConnectedNotificationBell(props) {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useWorkspaceNotifications();

  return (
    <NotificationBellView
      {...props}
      notifications={notifications}
      unreadCount={unreadCount}
      onMarkAsRead={markAsRead}
      onMarkAllAsRead={markAllAsRead}
    />
  );
}

export default function NotificationBellDropdown(props) {
  const queryClient = useContext(QueryClientContext);
  return queryClient ? (
    <ConnectedNotificationBell {...props} />
  ) : (
    <NotificationBellView {...props} />
  );
}
