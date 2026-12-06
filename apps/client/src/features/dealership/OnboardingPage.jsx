import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';

import { PageSkeleton } from '../../components/layout/PageSkeleton.jsx';
import { ErrorState, PageHeader, useToast } from '../../components/ui/index.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { DealershipForm } from './DealershipForm.jsx';
import { useMyDealership } from './useDealership.js';

/** After dealer sign-up: the profile must be complete before the dashboard opens (plan 6.2). */
export function OnboardingPage() {
  useDocumentTitle('Set up your dealership');
  const dealership = useMyDealership();
  const navigate = useNavigate();
  const toast = useToast();
  // Only a dealer who arrives already set up is sent away. Saving here also makes the
  // profile complete, and that must not override the move to the fleet.
  const [arrivedComplete, setArrivedComplete] = useState(null);
  if (dealership.data && arrivedComplete === null) setArrivedComplete(dealership.data.isComplete);

  if (dealership.isPending) return <PageSkeleton />;
  if (dealership.isError) {
    return (
      <div className="mx-auto w-full max-w-content px-5 py-16 md:px-8">
        <ErrorState onRetry={dealership.refetch} testId="onboarding-load-error" />
      </div>
    );
  }
  if (arrivedComplete ?? dealership.data.isComplete) return <Navigate to="/dealer" replace />;

  return (
    <div
      className="mx-auto flex w-full max-w-prose flex-col gap-8 px-5 py-10 md:py-16"
      data-testid="onboarding-page"
    >
      <PageHeader
        eyebrow="Step 1 of 2"
        rule
        title="Set up your dealership"
        description="Customers see these details on every car you list. Next, you add your first car."
      />
      <section className="rounded-md border border-hairline bg-surface-1 p-6 md:p-8">
        <DealershipForm
          dealership={dealership.data}
          submitLabel="Save and continue"
          onSaved={() => {
            toast.success('Your dealership is set up. Add your first car next.');
            navigate('/dealer/fleet', { replace: true });
          }}
        />
      </section>
    </div>
  );
}
