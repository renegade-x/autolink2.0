import { ImageUploader } from '../photos/ImageUploader.jsx';
import { StepActions } from './StepActions.jsx';

/**
 * Step 4: photos. Each change is saved as it happens, so Next only moves on.
 * @param {{ vehicle: Record<string, any>, onNext: () => void }} props
 */
export function PhotosStep({ vehicle, onNext }) {
  return (
    <div className="flex flex-col gap-6" data-testid="vehicle-photos">
      <ImageUploader vehicle={vehicle} />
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
