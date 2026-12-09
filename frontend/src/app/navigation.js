import { Bell, LayoutGrid, Settings } from 'lucide-react';

export const workspaceNavigation = [
  { id: 'rooms', label: 'My rooms', path: '/dashboard', icon: LayoutGrid, implemented: true },
  {
    id: 'notifications',
    label: 'Notifications',
    path: '/notifications',
    icon: Bell,
    implemented: true,
    milestone: 'M6',
  },
  {
    id: 'settings',
    label: 'Settings',
    path: '/settings',
    icon: Settings,
    implemented: true,
  },
];
