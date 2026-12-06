import { useMe } from '../../features/auth/useAuth.js';
import {
  NOTIFICATIONS_PAGE,
  NotificationBell,
} from '../../features/notifications/NotificationBell.jsx';
import { Button, Logo, Skeleton } from '../ui/index.js';
import { AccountMenu } from './AccountMenu.jsx';
import { ThemeToggle } from './ThemeToggle.jsx';

/**
 * Site header: logo, then the account area. Navigation links for search,
 * bookings and saved cars are added by the phases that build those pages.
 */
export function Header() {
  const { user, isLoading } = useMe();
  return (
    <header className="sticky top-0 z-(--z-sticky) border-b border-hairline bg-bg">
      <div className="mx-auto flex h-16 w-full max-w-content items-center justify-between gap-4 px-5 md:px-8">
        <Logo data-testid="header-logo" />
        <div className="flex items-center gap-1 md:gap-2">
          {isLoading ? (
            <Skeleton className="h-8 w-32" />
          ) : user ? (
            <>
              {/* Admins have no inbox: their actions notify others. */}
              {NOTIFICATIONS_PAGE[user.role] && <NotificationBell role={user.role} />}
              <AccountMenu user={user} />
            </>
          ) : (
            <>
              <ThemeToggle />
              <Button to="/login" variant="ghost" size="sm" data-testid="header-login">
                Log in
              </Button>
              <Button to="/signup" variant="secondary" size="sm" data-testid="header-signup">
                Sign up
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
