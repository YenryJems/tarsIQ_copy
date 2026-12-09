import { createElement, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { workspaceNavigation } from '@/app/navigation';
import { BrandWordmark } from '@/components/brand/BrandMark';
import { ToastNotice } from '@/components/ui/ToastNotification';
import { useAuth } from '@/features/auth';
import { NotificationBellDropdown } from '@/features/notifications';

// ---------- Route title helper ----------

function getPageTitle(pathname) {
  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) return 'My rooms';
  if (pathname === '/rooms/new') return 'Create a room';
  if (pathname === '/rooms/join') return 'Join a room';
  if (pathname.startsWith('/rooms/')) return 'Room workspace';
  if (pathname === '/notifications' || pathname.startsWith('/notifications/')) return 'Notifications';
  if (pathname === '/settings' || pathname.startsWith('/settings/')) return 'Account settings';
  return 'Workspace';
}

// ---------- Sidebar links ----------

function SidebarContent({
  collapsed = false,
  showBrand = false,
  pinned = false,
  settingsLinkState,
  onTogglePin,
  onNavigate,
  onSoonSelect,
}) {
  return (
    <div className="flex h-full flex-col gap-6 bg-white px-3 py-5">
      {showBrand && (
        <Link to="/dashboard" onClick={onNavigate} className="inline-flex items-center px-2 no-underline">
          <BrandWordmark size={36} textClassName="text-xl" />
        </Link>
      )}

      <nav aria-label="Primary workspace navigation" className="flex flex-1 flex-col gap-1.5">
        {workspaceNavigation.map(({ id, label, path, icon, implemented }) =>
          implemented ? (
            <NavLink
              key={id}
              to={path}
              state={path === '/settings' ? settingsLinkState : undefined}
              end={path === '/dashboard'}
              onClick={onNavigate}
              title={collapsed ? label : undefined}
              className={({ isActive }) =>
                `flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-blue-50 text-blue-600'
                    : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
                }`
              }
            >
              {createElement(icon, { className: 'h-5 w-5 shrink-0' })}
              <span className={collapsed ? 'sr-only' : 'truncate'}>{label}</span>
            </NavLink>
          ) : (
            <button
              key={id}
              type="button"
              title={collapsed ? `${label} (Soon)` : undefined}
              onClick={() => onSoonSelect(label)}
              className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-900"
            >
              {createElement(icon, { className: 'h-5 w-5 shrink-0' })}
              <span className={collapsed ? 'sr-only' : 'truncate'}>{label}</span>
              {!collapsed && (
                <span className="ml-auto rounded-lg bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-500">
                  Soon
                </span>
              )}
            </button>
          )
        )}
      </nav>

      {onTogglePin && (
        <div className="mt-auto border-t border-slate-200 pt-3">
          <button
            type="button"
            aria-label={pinned ? 'Collapse sidebar' : 'Pin sidebar open'}
            aria-pressed={pinned}
            title={pinned ? 'Collapse sidebar (auto-hide on hover)' : 'Pin sidebar open'}
            onClick={onTogglePin}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-900"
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
  );
}

// ---------- Account dropdown ----------

function AccountMenu({
  containerRef,
  displayName,
  settingsLinkState,
  open,
  onToggle,
  onClose,
  onLogout,
}) {
  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        aria-label="Account menu"
        aria-expanded={open}
        onClick={onToggle}
        className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 hover:bg-slate-50"
      >
        <span className="max-w-[160px] truncate">{displayName}</span>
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

function MobileDrawer({ open, settingsLinkState, onClose, onNavigate, onSoonSelect }) {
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
          <SidebarContent
            showBrand
            settingsLinkState={settingsLinkState}
            onNavigate={onNavigate}
            onSoonSelect={onSoonSelect}
          />
        </div>
      </aside>
    </div>
  );
}

// ---------- Main layout ----------

export default function WorkspaceLayout() {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarPinned, setSidebarPinned] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [soonNotice, setSoonNotice] = useState(null);

  const menuRef = useRef(null);
  const notificationsRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();

  const sidebarExpanded = sidebarPinned || sidebarHovered;
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
  const displayName = fullName || user?.name?.trim() || user?.email || 'Account';
  const pageTitle = getPageTitle(location.pathname);

  const settingsLinkState =
    location.pathname !== '/settings' && !location.pathname.startsWith('/settings/')
      ? {
          returnTo: `${location.pathname}${location.search}${location.hash}`,
          returnLabel: `Back to ${pageTitle}`,
        }
      : location.state;

  // Close open dropdowns on outside click or Escape
  useEffect(() => {
    if (!menuOpen && !notificationsOpen) return undefined;
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false);
      if (notificationsRef.current && !notificationsRef.current.contains(event.target)) {
        setNotificationsOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen, notificationsOpen]);

  const handleLogout = async () => {
    setMenuOpen(false);
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (error) {
      navigate('/login', { replace: true, state: { logoutError: error.message } });
    }
  };

  const handleSoonSelect = (label) => {
    setMobileOpen(false);
    setSoonNotice(`${label} will be available in a future update.`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Top header */}
      <header className="sticky top-0 z-40 flex h-[68px] items-center gap-3 border-b border-slate-200 bg-white px-4 sm:gap-4 sm:px-6">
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
          onClick={() => setSoonNotice(null)}
          aria-label="tarsIQ home"
          className="inline-flex shrink-0 items-center no-underline"
        >
          <BrandWordmark size={34} textClassName="text-xl" />
        </Link>

        <span aria-hidden="true" className="hidden h-5 w-px bg-slate-200 sm:block" />

        <div className="hidden min-w-0 items-center gap-2 text-sm font-medium text-slate-500 sm:flex">
          <span className="truncate">Personal workspace</span>
          <span aria-hidden="true">/</span>
          <span className="truncate font-semibold text-slate-900">{pageTitle}</span>
        </div>

        <div className="ml-auto flex items-center gap-2.5">
          <NotificationBellDropdown
            containerRef={notificationsRef}
            open={notificationsOpen}
            onToggle={() => {
              setNotificationsOpen(!notificationsOpen);
              setMenuOpen(false);
            }}
            onClose={() => setNotificationsOpen(false)}
          />

          <AccountMenu
            containerRef={menuRef}
            displayName={displayName}
            settingsLinkState={settingsLinkState}
            open={menuOpen}
            onToggle={() => {
              setMenuOpen(!menuOpen);
              setNotificationsOpen(false);
            }}
            onClose={() => setMenuOpen(false)}
            onLogout={handleLogout}
          />
        </div>
      </header>

      <MobileDrawer
        open={mobileOpen}
        settingsLinkState={settingsLinkState}
        onClose={() => setMobileOpen(false)}
        onNavigate={() => {
          setMobileOpen(false);
          setSoonNotice(null);
        }}
        onSoonSelect={handleSoonSelect}
      />

      {/* Sidebar + main page content */}
      <div className="flex flex-1">
        <div
          className={`relative z-30 hidden shrink-0 transition-[width] duration-200 md:block ${
            sidebarPinned ? 'w-56' : 'w-[72px]'
          }`}
        >
          <aside
            aria-label="Workspace sidebar"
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
            <SidebarContent
              collapsed={!sidebarExpanded}
              pinned={sidebarPinned}
              settingsLinkState={settingsLinkState}
              onTogglePin={() => {
                setSidebarPinned((pinned) => {
                  if (pinned) setSidebarHovered(false);
                  return !pinned;
                });
              }}
              onNavigate={() => setSoonNotice(null)}
              onSoonSelect={handleSoonSelect}
            />
          </aside>
        </div>

        <main className="w-full min-w-0 flex-1 px-6 py-7 md:px-10 md:py-9 xl:px-12">
          <ToastNotice message={soonNotice} type="info" triggerKey={soonNotice} />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
