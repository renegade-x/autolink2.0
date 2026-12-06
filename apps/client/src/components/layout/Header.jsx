import { Bell } from 'lucide-react';

import { useMe } from '../../features/auth/useAuth.js';
import { Button, IconButton, Logo, Skeleton } from '../ui/index.js';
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
              {/* Notifications arrive in Phase 11; the bell holds the layout until then. */}
              <IconButton label="Notifications" disabled data-testid="header-notifications">
                <Bell aria-hidden="true" />
              </IconButton>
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
