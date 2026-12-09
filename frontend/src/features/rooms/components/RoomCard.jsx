import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  Check,
  Copy,
  DoorOpen,
  MoreHorizontal,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import RolePill from '@/components/ui/RolePill';
import StatusBadge from '@/components/ui/StatusBadge';
import { ROOM_STATUS } from '../api/roomsPreview';

// ---------- Overflow action menu ----------

function RoomActionsMenu({ room, isArchived, isProctor, onToggleArchive, onDelete, onLeave }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setOpen(false);
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const runAction = (action) => {
    setOpen(false);
    action();
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        aria-label={`Room actions for ${room.title}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-50 hover:text-slate-900"
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={`${room.title} actions`}
          className="absolute right-0 z-20 mt-1.5 w-44 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            aria-label={isArchived ? `Restore ${room.title}` : `Archive ${room.title}`}
            onClick={() => runAction(() => onToggleArchive(room.id))}
            className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-900 hover:bg-slate-50"
          >
            {isArchived ? (
              <>
                <ArchiveRestore className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <span>Restore room</span>
              </>
            ) : (
              <>
                <Archive className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <span>Archive room</span>
              </>
            )}
          </button>

          {isProctor ? (
            <button
              type="button"
              role="menuitem"
              aria-label={`Delete ${room.title}`}
              onClick={() => runAction(() => onDelete(room))}
              className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-red-700 hover:bg-rose-50"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Delete room</span>
            </button>
          ) : (
            <button
              type="button"
              role="menuitem"
              aria-label={`Leave ${room.title}`}
              onClick={() => runAction(() => onLeave(room))}
              className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-red-700 hover:bg-rose-50"
            >
              <DoorOpen className="h-4 w-4" aria-hidden="true" />
              <span>Leave room</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- Room card ----------

export default function RoomCard({ room, meta, isArchived, onToggleArchive, onDelete, onLeave }) {
  const [copied, setCopied] = useState(false);

  const isProctor = room.myRole === 'PROCTOR';
  const memberCount = Number(room.memberCount ?? 0);
  const memberLabel = `${memberCount} ${memberCount === 1 ? 'test taker' : 'test takers'}`;

  const isUrgentExam =
    !isArchived &&
    (meta.status === ROOM_STATUS.LIVE_EXAM || /due|available|active/i.test(meta.nextExamLabel || ''));

  const topAccent = isArchived
    ? 'border-t-slate-300'
    : isProctor
      ? 'border-t-blue-600'
      : 'border-t-teal-600';

  const linkColor = isProctor
    ? 'text-blue-600 hover:text-blue-900'
    : 'text-teal-700 hover:text-teal-600';

  const handleCopyCode = () => {
    if (!room.joinCode) return;
    navigator.clipboard?.writeText(room.joinCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <article
      className={`flex flex-col rounded-2xl border border-slate-200 border-t-4 ${topAccent} bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md`}
    >
      {/* Top row: badges on left, join code + menu on right */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <RolePill role={room.myRole} />
          <StatusBadge variant="chip" status={meta.status} />
        </div>

        <div className="flex items-center gap-2">
          {room.joinCode && (
            <button
              type="button"
              onClick={handleCopyCode}
              aria-label={`Copy join code ${room.joinCode}`}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs font-bold tracking-widest text-slate-900 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600"
            >
              <span>{room.joinCode}</span>
              {copied ? (
                <Check className="h-4 w-4 text-teal-700" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              )}
            </button>
          )}

          <RoomActionsMenu
            room={room}
            isArchived={isArchived}
            isProctor={isProctor}
            onToggleArchive={onToggleArchive}
            onDelete={onDelete}
            onLeave={onLeave}
          />
        </div>
      </div>

      {/* Title & description */}
      <div className="mt-4 space-y-1.5">
        <h3 className="truncate text-xl font-bold text-slate-900">{room.title}</h3>
        <p className="line-clamp-2 min-h-[44px] text-sm text-slate-500">
          {room.description || meta.subtitle}
        </p>
      </div>

      {/* Metadata chips */}
      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-medium">
        <span className="rounded-lg bg-slate-50 px-3 py-1.5 text-slate-600">
          {isProctor ? memberLabel : room.proctorName || 'Room proctor'}
        </span>
        <span
          className={`rounded-lg px-3 py-1.5 font-semibold ${
            isUrgentExam ? 'bg-amber-50 text-amber-700' : 'bg-slate-50 text-slate-600'
          }`}
        >
          {meta.nextExamLabel}
        </span>
      </div>

      {/* Footer action */}
      <div className="mt-5 border-t border-slate-100 pt-4">
        <Link
          to={`/rooms/${room.id}`}
          className={`group flex items-center justify-between text-sm font-semibold no-underline ${linkColor}`}
        >
          <span>Open workspace</span>
          <span className="sr-only"> — {room.title}</span>
          <ArrowRight
            className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </Link>
      </div>
    </article>
  );
}
