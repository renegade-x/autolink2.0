import { LIMITS } from '@autolink/shared';
import { ImagePlus } from 'lucide-react';

import { EmptyState } from '../../../components/ui/index.js';
import { StepActions } from './StepActions.jsx';

/**
 * Step 4: photos. Upload arrives with the photo manager; until then this step says
 * how many photos the car has and what it needs to go live.
 * @param {{ vehicle: Record<string, any>, onNext: () => void }} props
 */
export function PhotosStep({ vehicle, onNext }) {
  const count = vehicle.photoCount ?? 0;
  return (
    <div className="flex flex-col gap-6" data-testid="vehicle-photos">
      <EmptyState
        icon={ImagePlus}
        title={count > 0 ? `${count} photo${count === 1 ? '' : 's'} added` : 'No photos yet'}
        description={`Photo upload is coming soon. A car needs at least ${LIMITS.PHOTOS.min} photo to go live, and can have up to ${LIMITS.PHOTOS.max}.`}
        data-testid="vehicle-photos-empty"
      />
      <StepActions
        vehicleId={vehicle.id}
        step={4}
        type="button"
        nextLabel="Continue"
        onNext={onNext}
      />
    </div>
  );
}
