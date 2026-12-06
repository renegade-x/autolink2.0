import { isVehicleEditable, VEHICLE_STATUSES, vehicleTitle } from '@autolink/shared';
import { useNavigate, useParams, useSearchParams } from 'react-router';

import { PageSkeleton } from '../../components/layout/PageSkeleton.jsx';
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  StatusBadge,
  useToast,
} from '../../components/ui/index.js';
import { isApiError } from '../../lib/api.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { useMyDealership } from '../dealership/useDealership.js';
import { StepProgress } from './StepProgress.jsx';
import { AvailabilityStep } from './steps/AvailabilityStep.jsx';
import { BasicsStep } from './steps/BasicsStep.jsx';
import { FeaturesRulesStep } from './steps/FeaturesRulesStep.jsx';
import { PhotosStep } from './steps/PhotosStep.jsx';
import { PricingStep } from './steps/PricingStep.jsx';
import {
  useCreateVehicle,
  useDealerVehicle,
  usePublishVehicle,
  useSetVehicleFeatures,
  useSetVehicleRules,
  useUpdateVehicle,
} from './useFleet.js';
import { stepFromParam, stepPath } from './vehicleForm.js';

const PAGE = 'flex max-w-content flex-col gap-8 px-5 py-8 md:px-8 md:py-10';

/** @param {{ children: import('react').ReactNode }} props */
const Page = ({ children }) => <div className={PAGE}>{children}</div>;

/** @param {{ title: string, vehicle?: Record<string, any>, step: number, children: import('react').ReactNode }} props */
function FormFrame({ title, vehicle, step, children }) {
  return (
    <div className={PAGE} data-testid="vehicle-form-page">
      <PageHeader
        eyebrow={vehicle ? 'Edit car' : 'New car'}
        title={title}
        actions={vehicle && <StatusBadge kind="vehicle" status={vehicle.status} />}
      />
      <StepProgress current={step} vehicleId={vehicle?.id} />
      <section className="rounded-md border border-hairline bg-surface-1 p-5 md:p-8">
        {children}
      </section>
    </div>
  );
}

/** /dealer/fleet/new: step 1 only, until the first save creates the draft. */
export function NewVehiclePage() {
  useDocumentTitle('Add a car');
  const dealership = useMyDealership();
  const create = useCreateVehicle();
  const navigate = useNavigate();
  const toast = useToast();
  const prefill = { city: dealership.data?.city, pickupArea: dealership.data?.area };

  return (
    <FormFrame title="Add a car" step={1}>
      <BasicsStep
        prefill={prefill}
        create={create.mutateAsync}
        update={create.mutateAsync}
        onSaved={(vehicle) => {
          toast.success('Draft saved. Set the price next.');
          navigate(stepPath(vehicle.id, 2), { replace: true });
        }}
      />
    </FormFrame>
  );
}

/** /dealer/fleet/:id/edit?step=n */
export function EditVehiclePage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const step = stepFromParam(searchParams.get('step'));
  const query = useDealerVehicle(id);
  const vehicle = query.data;
  const title = vehicle ? vehicleTitle(vehicle) : 'Edit car';
  useDocumentTitle(title);

  if (query.isPending) return <PageSkeleton />;
  if (query.isError) {
    const missing = isApiError(query.error) && [403, 404].includes(query.error.status);
    return (
      <Page>
        {missing ? (
          <EmptyState
            title="Car not found"
            description="It may have been removed, or it belongs to another dealership."
            action={<Button to="/dealer/fleet">Back to fleet</Button>}
            data-testid="vehicle-not-found"
          />
        ) : (
          <ErrorState onRetry={query.refetch} testId="vehicle-load-error" />
        )}
      </Page>
    );
  }
  if (!isVehicleEditable(vehicle.status)) {
    return (
      <Page>
        <EmptyState
          title="This car is archived"
          description="Unarchive it from your fleet before editing it."
          action={<Button to="/dealer/fleet?status=archived">Back to fleet</Button>}
          data-testid="vehicle-read-only"
        />
      </Page>
    );
  }
  return (
    <FormFrame title={title} vehicle={vehicle} step={step}>
      <VehicleStep key={step} vehicle={vehicle} step={step} />
    </FormFrame>
  );
}

/** @param {{ vehicle: Record<string, any>, step: number }} props */
function VehicleStep({ vehicle, step }) {
  const navigate = useNavigate();
  const toast = useToast();
  const update = useUpdateVehicle(vehicle.id);
  const features = useSetVehicleFeatures(vehicle.id);
  const rules = useSetVehicleRules(vehicle.id);
  const publish = usePublishVehicle(vehicle.id);
  const next = () => navigate(stepPath(vehicle.id, step + 1));
  const toFleet = () => navigate('/dealer/fleet');

  switch (step) {
    case 2:
      return <PricingStep vehicle={vehicle} update={update.mutateAsync} onSaved={next} />;
    case 3:
      return (
        <FeaturesRulesStep
          vehicle={vehicle}
          saveFeatures={features.mutateAsync}
          saveRules={rules.mutateAsync}
          onSaved={next}
        />
      );
    case 4:
      return <PhotosStep vehicle={vehicle} onNext={next} />;
    case 5:
      return (
        <AvailabilityStep
          vehicle={vehicle}
          publish={publish.mutateAsync}
          onPublished={() => {
            toast.success('Your car is live.');
            toFleet();
          }}
          onDone={() => {
            toast.success(
              vehicle.status === VEHICLE_STATUSES.DRAFT ? 'Draft saved.' : 'Changes saved.',
            );
            toFleet();
          }}
        />
      );
    default:
      return (
        <BasicsStep
          vehicle={vehicle}
          create={update.mutateAsync}
          update={update.mutateAsync}
          onSaved={next}
        />
      );
  }
}
