/**
 * Route guards. They only shape navigation: the API enforces every permission
 * (CLAUDE.md 8).
 */
import { CloudOff } from 'lucide-react';
import { Fragment } from 'react';
import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router';

import { PageSkeleton } from '../../components/layout/PageSkeleton.jsx';
import { Button, EmptyState } from '../../components/ui/index.js';
import { ForbiddenPage } from '../../pages/ForbiddenPage.jsx';
import { loginPathFor, pathAfterLogin } from './redirects.js';
import { useMe } from './useAuth.js';

/**
 * Shown when the session check itself failed (API down), so a signed-in user is not
 * sent to the login page by mistake.
 * @param {{ onRetry: Function }} props
 */
function SessionCheckFailed({ onRetry }) {
  return (
    <div className="mx-auto flex w-full max-w-content flex-1 items-center px-5 py-16 md:px-8">
      <EmptyState
        icon={CloudOff}
        className="w-full"
        data-testid="session-check-failed"
        title="We could not reach AutoLink"
        description="Check your connection and try again."
        action={
          <Button onClick={() => onRetry()} data-testid="session-check-retry">
            Try again
          </Button>
        }
      />
    </div>
  );
}

/** Signed-in users only; guests go to /login?next=<this page>. */
export function RequireAuth({ children }) {
  const { user, isLoading, isError, refetch, signedOut } = useMe();
  const location = useLocation();
  if (isLoading) return <PageSkeleton />;
  if (isError && !user) return <SessionCheckFailed onRetry={refetch} />;
  if (!user) return <Navigate to={signedOut ? '/' : loginPathFor(location)} replace />;
  return children ?? <Outlet />;
}

/**
 * Signed-in users with one of the roles. Guests go to login; other roles see 403.
 * @param {{ roles: string[], children?: import('react').ReactNode,
 *   frame?: import('react').ComponentType<{ children: import('react').ReactNode }> }} props
 *   frame wraps the 403 and retry states when the guard sits outside any page shell
 */
export function RequireRole({ roles, children, frame: Frame = Fragment }) {
  const { user, isLoading, isError, refetch, signedOut } = useMe();
  const location = useLocation();
  if (isLoading) return <PageSkeleton />;
  if (isError && !user) {
    return (
      <Frame>
        <SessionCheckFailed onRetry={refetch} />
      </Frame>
    );
  }
  if (!user) return <Navigate to={signedOut ? '/' : loginPathFor(location)} replace />;
  if (!roles.includes(user.role)) {
    return (
      <Frame>
        <ForbiddenPage />
      </Frame>
    );
  }
  return children ?? <Outlet />;
}

/** Login and sign-up: someone already signed in goes where they would after login. */
export function GuestOnly({ children }) {
  const { user, isLoading } = useMe();
  const [params] = useSearchParams();
  if (isLoading) return <PageSkeleton />;
  if (user) return <Navigate to={pathAfterLogin(user, params.get('next'))} replace />;
  return children ?? <Outlet />;
}
