import { Navigate, Outlet } from 'react-router';

import { PageSkeleton } from '../../components/layout/PageSkeleton.jsx';
import { ErrorState } from '../../components/ui/index.js';
import { useMyDealership } from './useDealership.js';

/**
 * Dealer dashboard pages need a complete dealership profile; until then the dealer
 * finishes onboarding. Only shapes navigation: the API enforces the rule too.
 */
export function RequireCompleteDealership() {
  const dealership = useMyDealership();
  if (dealership.isPending) return <PageSkeleton />;
  if (dealership.isError) {
    return (
      <div className="mx-auto w-full max-w-content px-5 py-16 md:px-8">
        <ErrorState onRetry={dealership.refetch} testId="dealership-load-error" />
      </div>
    );
  }
  if (!dealership.data.isComplete) return <Navigate to="/dealer/onboarding" replace />;
  return <Outlet />;
}
