import {
  Bell,
  CalendarCheck,
  CalendarDays,
  Car,
  Inbox,
  LayoutDashboard,
  Star,
  Store,
  Wallet,
} from 'lucide-react';
import { Outlet } from 'react-router';

import { useMyDealership } from '../../features/dealership/useDealership.js';
import { Header } from './Header.jsx';
import { BottomNav, SideNav } from './ShellNav.jsx';

/** The nine dealer areas (PRD 5.11), in sidebar order. */
export const DEALER_NAV = Object.freeze([
  {
    to: '/dealer',
    label: 'Overview',
    icon: LayoutDashboard,
    testId: 'dealer-nav-overview',
    end: true,
  },
  { to: '/dealer/requests', label: 'Requests', icon: Inbox, testId: 'dealer-nav-requests' },
  { to: '/dealer/bookings', label: 'Bookings', icon: CalendarCheck, testId: 'dealer-nav-bookings' },
  { to: '/dealer/fleet', label: 'Fleet', icon: Car, testId: 'dealer-nav-fleet' },
  { to: '/dealer/calendar', label: 'Calendar', icon: CalendarDays, testId: 'dealer-nav-calendar' },
  { to: '/dealer/earnings', label: 'Earnings', icon: Wallet, testId: 'dealer-nav-earnings' },
  { to: '/dealer/reviews', label: 'Reviews', icon: Star, testId: 'dealer-nav-reviews' },
  { to: '/dealer/profile', label: 'Dealership profile', icon: Store, testId: 'dealer-nav-profile' },
  {
    to: '/dealer/notifications',
    label: 'Notifications',
    icon: Bell,
    testId: 'dealer-nav-notifications',
  },
]);

/** Dealer dashboard: header, sidebar (desktop) or bottom tabs (mobile), page. */
export function DealerShell() {
  const { data: dealership } = useMyDealership();
  const dealershipBlock = (
    <div className="flex flex-col gap-1 border-b border-hairline px-3 pb-4">
      <span className="eyebrow">Dealership</span>
      <span className="truncate text-sm font-semibold" data-testid="dealer-shell-name">
        {dealership?.businessName}
      </span>
    </div>
  );
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <div className="flex flex-1">
        <SideNav label="Dealer dashboard" items={DEALER_NAV} rosso header={dealershipBlock} />
        <main
          id="main"
          tabIndex={-1}
          className="flex min-w-0 flex-1 flex-col pb-20 outline-none lg:pb-0"
        >
          <Outlet />
        </main>
      </div>
      <BottomNav label="Dealer dashboard" items={DEALER_NAV} />
    </div>
  );
}
