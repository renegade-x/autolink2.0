import { VEHICLE_STATUSES } from '@autolink/shared';
import { CalendarDays } from 'lucide-react';
import { useState } from 'react';

import { Button, EmptyState, FormAlert } from '../../../components/ui/index.js';
import { messageWithDetails } from '../../../lib/formErrors.js';
import { StepActions } from './StepActions.jsx';

/**
 * Step 5: availability (blocked dates arrive with the calendar) and publishing.
 * A draft can be saved as it is or published; the server says what is missing.
 * @param {{ vehicle: Record<string, any>, publish: () => Promise<any>,
 *   onPublished: () => void, onDone: () => void }} props
 */
export function AvailabilityStep({ vehicle, publish, onPublished, onDone }) {
  const [error, setError] = useState(null);
  const [publishing, setPublishing] = useState(false);
  const draft = vehicle.status === VEHICLE_STATUSES.DRAFT;

  const onPublish = async () => {
    setError(null);
    setPublishing(true);
    try {
      await publish();
      onPublished();
    } catch (problem) {
      setError(messageWithDetails(problem));
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="flex flex-col gap-6" data-testid="vehicle-availability">
      <EmptyState
        icon={CalendarDays}
        title="Available every day"
        description="Customers can book any free date. Blocking dates for servicing or personal use is coming soon."
        data-testid="vehicle-availability-note"
      />
      <FormAlert message={error} testId="vehicle-publish-error" />
      <StepActions
        vehicleId={vehicle.id}
        step={5}
        type="button"
        nextLabel={draft ? 'Publish' : 'Done'}
        saving={publishing}
        onNext={draft ? onPublish : onDone}
      >
        {draft && (
          <Button variant="secondary" onClick={onDone} data-testid="vehicle-save-draft">
            Save draft and exit
          </Button>
        )}
      </StepActions>
    </div>
  );
}
