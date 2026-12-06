import { Car, LayoutDashboard, Users } from 'lucide-react';
import { Outlet } from 'react-router';

import { Header } from './Header.jsx';
import { BottomNav, SideNav } from './ShellNav.jsx';

export const ADMIN_NAV = Object.freeze([
  {
    to: '/admin',
    label: 'Overview',
    icon: LayoutDashboard,
    testId: 'admin-nav-overview',
    end: true,
  },
  { to: '/admin/users', label: 'Users', icon: Users, testId: 'admin-nav-users' },
  { to: '/admin/listings', label: 'Listings', icon: Car, testId: 'admin-nav-listings' },
]);

/** Admin panel: header, sidebar (desktop) or bottom tabs (mobile), page. */
export function AdminShell() {
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <div className="flex flex-1">
        <SideNav label="Admin panel" items={ADMIN_NAV} />
        <main
          id="main"
          tabIndex={-1}
          className="flex min-w-0 flex-1 flex-col pb-20 outline-none lg:pb-0"
        >
          <Outlet />
        </main>
      </div>
      <BottomNav label="Admin panel" items={ADMIN_NAV} />
    </div>
  );
}
