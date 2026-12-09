import { createElement, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  DoorOpen,
  FileText,
  LayoutGrid,
  LineChart,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BrandWordmark } from '@/components/brand/BrandMark';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import RolePill from '@/components/ui/RolePill';
import { ToastNotice } from '@/components/ui/ToastNotification';
import { useAuth } from '@/features/auth';
import { NotificationBellDropdown } from '@/features/notifications';
import { toApiError } from '@/lib/httpClient';
import { roomApi } from '../api/roomApi';

// ---------- Navigation config ----------

const PROCTOR_NAV_GROUPS = [
  {
    title: 'Monitor',
    items: [
      { id: 'overview', label: 'Room overview', icon: LayoutGrid },
      { id: 'review-attempts', label: 'Results & review', icon: ClipboardList },
      { id: 'insights', label: 'Room insights', icon: LineChart },
      { id: 'participants', label: 'Participants', icon: Users },
    ],
  },
  {
    title: 'Authoring',
    items: [
      { id: 'materials', label: 'Materials', icon: FileText },
      { id: 'studio', label: 'Exam studio', icon: Sparkles },
    ],
  },
  {
    title: 'Admin',
    items: [{ id: 'room-settings', label: 'Room settings', icon: Settings }],
  },
];

const PROCTOR_NAV = [
  ...PROCTOR_NAV_GROUPS.flatMap((group) => group.items),
  { id: 'notifications', label: 'Notifications', icon: Bell },
];

const TEST_TAKER_NAV = [
  { id: 'overview', label: 'Room overview', icon: LayoutGrid },
  { id: 'exams', label: 'Exams', icon: ClipboardCheck },
  { id: 'materials', label: 'Materials', icon: BookOpen },
  { id: 'optional-practice', label: 'Practice studio', icon: Sparkles },
];

const SEARCHABLE_SECTIONS = new Set([
  'participants',
  'materials',
  'studio',
  'review-attempts',
  'exams',
]);

// ---------- Sidebar ----------

function RoomSidebarContent({
  collapsed = false,
  showBrand = false,
  pinned = false,
  onTogglePin,
  isProctor,
  activeSection,
  reviewBadgeCount = 0,
  onSelectSection,
  onCloseMobile,
}) {
  const effectiveActive = activeSection === 'editor' ? 'studio' : activeSection;
  const groups = isProctor
    ? PROCTOR_NAV_GROUPS
    : [{ title: 'Workspace', items: TEST_TAKER_NAV }];

  return (
    <div className="flex h-full flex-col bg-white px-3 py-6">
      {showBrand && (
        <Link
          to="/dashboard"
          onClick={onCloseMobile}
          className="mb-6 inline-flex items-center px-2 no-underline"
        >
          <BrandWordmark size={36} textClassName="text-xl" />
        </Link>
      )}

      <nav aria-label="Room workspace navigation" className="flex flex-1 flex-col">
        <div
          role="tablist"
          aria-label="Room sections"
          className={`flex flex-col ${collapsed ? 'gap-4' : 'gap-7'}`}
        >
          {groups.map((group) => (
            <div key={group.title} className="space-y-2">
              {!collapsed && isProctor && (
                <p className="px-3.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
                  {group.title}
                </p>
              )}
              <div className="flex flex-col gap-1.5">
                {group.items.map(({ id, label, icon }) => {
                  const isActive = effectiveActive === id;
                  const showBadge = id === 'review-attempts' && reviewBadgeCount > 0;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      title={collapsed ? label : undefined}
                      aria-selected={isActive}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => {
                        onSelectSection(id);
                        onCloseMobile?.();
                      }}
                      className={`flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition ${
                        isActive
                          ? 'bg-blue-50 font-semibold text-blue-600'
                          : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      {createElement(icon, { className: 'h-5 w-5 shrink-0' })}
                      <span className={collapsed ? 'sr-only' : 'truncate'}>{label}</span>
                      {!collapsed && showBadge && (
                        <span className="ml-auto rounded-lg bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700">
                          {reviewBadgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Link
            to="/dashboard"
            onClick={onCloseMobile}
            title={collapsed ? 'All rooms' : undefined}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-500 no-underline hover:bg-slate-50 hover:text-slate-900"
          >
            <ArrowLeft className="h-5 w-5 shrink-0" />
            <span className={collapsed ? 'sr-only' : 'truncate'}>All rooms</span>
          </Link>

          {onTogglePin && (
            <div className="mt-2.5 border-t border-slate-100 pt-2.5">
              <button
                type="button"
                aria-label={pinned ? 'Collapse sidebar' : 'Pin sidebar open'}
                aria-pressed={pinned}
                title={pinned ? 'Collapse sidebar (auto-hide on hover)' : 'Pin sidebar open'}
                onClick={onTogglePin}
                className="flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-900"
              >
                {pinned ? (
                  <PanelLeftClose className="h-5 w-5 shrink-0" />
                ) : (
                  <PanelLeftOpen className="h-5 w-5 shrink-0" />
                )}
                <span className={collapsed ? 'sr-only' : 'truncate'}>
                  {pinned ? 'Collapse sidebar' : 'Pin sidebar'}
                </span>
              </button>
            </div>
          )}
        </div>
      </nav>
    </div>
  );
}

// ---------- Header dropdowns ----------

function RoomSwitcherDropdown({
  containerRef,
  room,
  switchableRooms,
  open,
  onToggle,
  onSelectRoom,
}) {
  if (!room?.title) return null;

  return (
    <>
      <span aria-hidden="true" className="hidden h-5 w-px bg-slate-200 sm:block" />
      <div className="relative hidden min-w-0 items-center sm:flex" ref={containerRef}>
        {switchableRooms.length > 1 ? (
          <>
            <button
              type="button"
              aria-label="Switch room"
              aria-expanded={open}
              onClick={onToggle}
              className="inline-flex max-w-[240px] cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-slate-900 hover:bg-slate-50"
            >
              <h2 className="truncate">{room.title}</h2>
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
            </button>

            {open && (
              <div className="absolute top-full left-0 z-50 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg">
                <p className="px-3.5 py-1.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
                  Switch room
                </p>
                <div className="max-h-64 overflow-y-auto">
                  {switchableRooms.map((item) => {
                    const isCurrent = String(item.id) === String(room.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectRoom(item.id, isCurrent)}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2 text-left text-xs ${
                          isCurrent
                            ? 'bg-blue-50 font-semibold text-blue-600'
                            : 'text-slate-900 hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">{item.title}</span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <span className="text-xs text-slate-500">
                            {item.myRole === 'PROCTOR' ? 'Proctor' : 'Test taker'}
                          </span>
                          {isCurrent && <Check className="h-3.5 w-3.5 text-blue-600" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        ) : (
          <h2 className="max-w-[200px] truncate text-sm font-semibold text-slate-900 lg:max-w-[260px]">
            {room.title}
          </h2>
        )}
      </div>
    </>
  );
}

function RoomAccountMenu({
  containerRef,
  displayName,
  settingsLinkState,
  isProctor,
  open,
  onToggle,
  onClose,
  onOpenLeaveDialog,
  onLogout,
}) {
  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        aria-label="Account menu"
        aria-expanded={open}
        onClick={onToggle}
        className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 hover:bg-slate-50"
      >
        <span className="max-w-[140px] truncate">{displayName}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-48 rounded-xl border border-slate-200 bg-white py-1.5 shadow-md">
          <Link
            to="/settings"
            state={settingsLinkState}
            onClick={onClose}
            className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-900 hover:bg-slate-50"
          >
            <Settings className="h-4 w-4 text-slate-500" />
            Account settings
          </Link>
          {!isProctor && (
            <button
              type="button"
              onClick={onOpenLeaveDialog}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-red-700 hover:bg-rose-50"
            >
              <DoorOpen className="h-4 w-4" />
              Leave room
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-slate-900 hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4 text-slate-500" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

// ---------- Mobile drawer ----------

function RoomMobileDrawer({
  open,
  onClose,
  isProctor,
  activeSection,
  reviewBadgeCount,
  onSelectSection,
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex md:hidden">
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={onClose} />
      <aside className="relative z-10 flex w-60 max-w-[80vw] flex-col bg-white shadow-xl">
        <div className="flex items-center justify-end border-b border-slate-200 px-4 py-3">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">
          <RoomSidebarContent
            showBrand
            isProctor={isProctor}
            activeSection={activeSection}
            reviewBadgeCount={reviewBadgeCount}
            onSelectSection={onSelectSection}
            onCloseMobile={onClose}
          />
        </div>
      </aside>
    </div>
  );
}

// ---------- Main shell ----------

export default function RoomWorkspaceShell({
  room,
  activeSection,
  reviewBadgeCount = 0,
  onSelectSection,
  searchQuery = '',
  onSearchChange,
  soonNotice,
  children,
}) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarPinned, setSidebarPinned] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [roomSwitcherOpen, setRoomSwitcherOpen] = useState(false);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [leaveError, setLeaveError] = useState('');

  const menuRef = useRef(null);
  const notificationsRef = useRef(null);
  const switcherRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: myRoomsData } = useQuery({
    queryKey: ['my-rooms'],
    queryFn: roomApi.getMyRooms,
    staleTime: 60_000,
    retry: false,
  });

  const switchableRooms = useMemo(
    () => [...(myRoomsData?.proctoring || []), ...(myRoomsData?.joined || [])],
    [myRoomsData]
  );

  const leaveMutation = useMutation({
    mutationFn: () => roomApi.leaveRoom(room.id),
    onSuccess: () => {
      setLeaveDialogOpen(false);
      queryClient.removeQueries({
        predicate: ({ queryKey }) =>
          ['room-detail', 'room-quizzes', 'room-materials', 'room-attempts'].includes(queryKey[0]) &&
          [room.id, String(room.id)].includes(queryKey[1]),
      });
      queryClient.invalidateQueries({ queryKey: ['my-rooms'] });
      navigate('/dashboard', { replace: true });
    },
    onError: (error) => setLeaveError(toApiError(error).message),
  });

  const sidebarExpanded = sidebarPinned || sidebarHovered;
  const isProctor = room?.myRole === 'PROCTOR';
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
  const displayName = fullName || user?.name?.trim() || user?.email || 'Account';
  const showHeaderSearch = Boolean(onSearchChange) && SEARCHABLE_SECTIONS.has(activeSection);

  const activeNavItem = (isProctor ? PROCTOR_NAV : TEST_TAKER_NAV).find(
    (item) => item.id === (activeSection === 'editor' ? 'studio' : activeSection)
  );
  const settingsLinkState = {
    returnTo: `${location.pathname}${location.search}${location.hash}`,
    returnSection: activeSection,
    returnLabel: room?.title
      ? activeNavItem?.label
        ? `Back to ${room.title} · ${activeNavItem.label}`
        : `Back to ${room.title}`
      : 'Back to room',
  };

  useEffect(() => {
    if (!menuOpen && !notificationsOpen && !roomSwitcherOpen) return undefined;
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false);
      if (notificationsRef.current && !notificationsRef.current.contains(event.target)) {
        setNotificationsOpen(false);
      }
      if (switcherRef.current && !switcherRef.current.contains(event.target)) {
        setRoomSwitcherOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setNotificationsOpen(false);
        setRoomSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen, notificationsOpen, roomSwitcherOpen]);

  const handleLogout = async () => {
    setMenuOpen(false);
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (error) {
      navigate('/login', { replace: true, state: { logoutError: error.message } });
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-40 flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 md:h-[68px] md:flex-nowrap md:px-6 md:py-0">
        <button
          type="button"
          aria-label="Open navigation"
          onClick={() => setMobileOpen(true)}
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-900 md:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <Link
          to="/dashboard"
          aria-label="tarsIQ home"
          className="inline-flex shrink-0 items-center no-underline"
        >
          <BrandWordmark size={34} textClassName="text-xl" />
        </Link>

        <RoomSwitcherDropdown
          containerRef={switcherRef}
          room={room}
          switchableRooms={switchableRooms}
          open={roomSwitcherOpen}
          onToggle={() => setRoomSwitcherOpen(!roomSwitcherOpen)}
          onSelectRoom={(roomId, isCurrent) => {
            setRoomSwitcherOpen(false);
            if (!isCurrent) navigate(`/rooms/${roomId}`);
          }}
        />

        {showHeaderSearch && (
          <div className="relative order-last w-full md:order-none md:ml-2 md:w-56 lg:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              aria-label="Search this room"
              placeholder="Search this room"
              value={searchQuery}
              onChange={(event) => onSearchChange?.(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-50"
            />
          </div>
        )}

        <div className="ml-auto flex items-center gap-2.5">
          <RolePill role={room?.myRole} />

          <NotificationBellDropdown
            containerRef={notificationsRef}
            open={notificationsOpen}
            onToggle={() => {
              setNotificationsOpen(!notificationsOpen);
              setMenuOpen(false);
            }}
            onClose={() => setNotificationsOpen(false)}
          />

          <RoomAccountMenu
            containerRef={menuRef}
            displayName={displayName}
            settingsLinkState={settingsLinkState}
            isProctor={isProctor}
            open={menuOpen}
            onToggle={() => {
              setMenuOpen(!menuOpen);
              setNotificationsOpen(false);
            }}
            onClose={() => setMenuOpen(false)}
            onOpenLeaveDialog={() => {
              setMenuOpen(false);
              setLeaveError('');
              setLeaveDialogOpen(true);
            }}
            onLogout={handleLogout}
          />
        </div>
      </header>

      <ConfirmDialog
        open={leaveDialogOpen}
        title={`Leave ${room?.title || 'this room'}?`}
        message={`${leaveError ? `${leaveError} ` : ''}You will lose access to this room, but your exam history will be kept. You can rejoin with the room code unless the proctor has removed your access.`}
        confirmLabel="Leave room"
        tone="danger"
        loading={leaveMutation.isPending}
        onClose={() => setLeaveDialogOpen(false)}
        onConfirm={() => leaveMutation.mutate()}
      />

      <RoomMobileDrawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        isProctor={isProctor}
        activeSection={activeSection}
        reviewBadgeCount={reviewBadgeCount}
        onSelectSection={onSelectSection}
      />

      <div className="flex flex-1">
        <div
          className={`relative z-30 hidden shrink-0 transition-[width] duration-200 md:block ${
            sidebarPinned ? 'w-56' : 'w-[72px]'
          }`}
        >
          <aside
            aria-label="Room workspace sidebar"
            onMouseEnter={() => setSidebarHovered(true)}
            onMouseLeave={() => setSidebarHovered(false)}
            onFocus={() => setSidebarHovered(true)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setSidebarHovered(false);
            }}
            className={`sticky top-[68px] flex h-[calc(100vh-68px)] flex-col overflow-x-hidden overflow-y-auto border-r border-slate-200 bg-white transition-[width,box-shadow] duration-200 ${
              sidebarExpanded ? 'w-56' : 'w-[72px]'
            } ${!sidebarPinned && sidebarHovered ? 'shadow-xl' : ''}`}
          >
            <RoomSidebarContent
              collapsed={!sidebarExpanded}
              pinned={sidebarPinned}
              onTogglePin={() => {
                setSidebarPinned((pinned) => {
                  if (pinned) setSidebarHovered(false);
                  return !pinned;
                });
              }}
              isProctor={isProctor}
              activeSection={activeSection}
              reviewBadgeCount={reviewBadgeCount}
              onSelectSection={onSelectSection}
            />
          </aside>
        </div>

        <main className="w-full min-w-0 flex-1 p-6 md:px-10 md:py-8 xl:px-12">
          <ToastNotice message={soonNotice} type="info" triggerKey={soonNotice} />
          {children}
        </main>
      </div>
    </div>
  );
}
