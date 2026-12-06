import { LIMITS } from '@autolink/shared';
import { ImagePlus } from 'lucide-react';
import { useId, useRef, useState } from 'react';

import { useToast } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/api.js';
import { cn } from '../../../lib/cn.js';
import { LeaveGuardDialog, useLeaveGuard } from '../../../lib/useLeaveGuard.jsx';
import { useDeletePhoto, useReorderPhotos, useSetCoverPhoto } from '../useFleet.js';
import { PHOTO_ACCEPT } from './photoFiles.js';
import { PhotoGrid } from './PhotoGrid.jsx';
import { PhotoQueue } from './PhotoQueue.jsx';
import { usePhotoUploads } from './usePhotoUploads.js';

const MAX_MB = LIMITS.PHOTO_MAX_BYTES / (1024 * 1024);
const GUIDANCE = [
  'Landscape, with the whole car in the frame',
  'A plain background in daylight',
  'No watermarks or text on the photo',
];

/** @param {{ onFiles: (files: File[]) => void, disabled: boolean, remaining: number }} props */
function DropZone({ onFiles, disabled, remaining }) {
  const inputRef = useRef(null);
  const hintId = useId();
  const [over, setOver] = useState(false);

  return (
    <div
      onDragOver={(event) => {
        // Only files from outside; photo cards dragged within the grid are not drops here.
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        setOver(false);
        if (!disabled) onFiles([...event.dataTransfer.files]);
      }}
      className={cn(
        'flex flex-col items-center gap-3 rounded-md border border-dashed px-6 py-10 text-center',
        over ? 'border-accent bg-surface-2' : 'border-hairline',
      )}
      data-testid="photo-dropzone"
    >
      <ImagePlus aria-hidden="true" className="size-8 text-fg-subtle" />
      <p className="heading text-base">Drag photos here</p>
      <button
        type="button"
        disabled={disabled}
        aria-describedby={hintId}
        onClick={() => inputRef.current?.click()}
        className="inline-flex h-control items-center rounded-sm border border-hairline px-6 text-sm font-bold hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50"
        data-testid="photo-choose"
      >
        Choose photos
      </button>
      <p id={hintId} className="text-meta text-fg-muted">
        {disabled
          ? `This car has ${LIMITS.PHOTOS.max} photos, the most it can have.`
          : `JPG, PNG, WebP, AVIF or HEIC, up to ${MAX_MB} MB each. ${remaining} more allowed.`}
      </p>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={PHOTO_ACCEPT}
        hidden
        name="photos"
        data-testid="photo-input"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
    </div>
  );
}

/**
 * Photos of one car (PRD 5.4): add (pick or drop, HEIC converted), see each file's
 * progress or error, then order, set the cover, replace or remove.
 * @param {{ vehicle: Record<string, any> }} props
 */
export function ImageUploader({ vehicle }) {
  const toast = useToast();
  const reorder = useReorderPhotos(vehicle.id);
  const setCover = useSetCoverPhoto(vehicle.id);
  const remove = useDeletePhoto(vehicle.id);
  const uploads = usePhotoUploads(vehicle);
  const { blocker } = useLeaveGuard(uploads.busy);

  const editing = reorder.isPending || setCover.isPending || remove.isPending;
  const images = reorder.isPending ? orderBy(vehicle.images, reorder.variables) : vehicle.images;
  const onError = (error) => toast.error(errorMessage(error));
  const pending = uploads.items.filter((item) => item.status !== 'failed').length;
  const remaining = Math.max(0, LIMITS.PHOTOS.max - vehicle.images.length - pending);

  return (
    <div className="flex flex-col gap-6" data-testid="image-uploader">
      <div className="grid gap-6 md:grid-cols-[1fr_16rem]">
        <DropZone onFiles={uploads.add} disabled={remaining === 0} remaining={remaining} />
        <div className="flex flex-col gap-2 text-sm" data-testid="photo-guidance">
          <p className="eyebrow">Photos that get booked</p>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-fg-muted">
            {GUIDANCE.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
          <p className="text-fg-muted">The first photo is the cover customers see in search.</p>
        </div>
      </div>
      <PhotoQueue items={uploads.items} onRetry={uploads.retry} onDismiss={uploads.dismiss} />
      {images.length > 0 ? (
        <PhotoGrid
          images={images}
          busy={editing}
          onReorder={(ids) => reorder.mutate(ids, { onError })}
          onSetCover={(id) => setCover.mutate(id, { onError })}
          onRemove={(id) => remove.mutate(id, { onError })}
          onReplace={(id, file) => uploads.add([file], { replaces: id })}
        />
      ) : (
        pending === 0 && (
          <p className="text-sm text-fg-muted" data-testid="photo-none">
            No photos yet. A car needs at least {LIMITS.PHOTOS.min} photo to go live.
          </p>
        )
      )}
      <LeaveGuardDialog
        blocker={blocker}
        description="Photos are still uploading. If you leave now, they will not be saved."
      />
    </div>
  );
}

/** The photos in the order a pending reorder will give them (shown right away). */
function orderBy(images, ids) {
  const byId = new Map(images.map((image) => [image.id, image]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}
