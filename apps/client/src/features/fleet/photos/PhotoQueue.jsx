import { CircleAlert, ImageIcon, RotateCcw, X } from 'lucide-react';

import { IconButton } from '../../../components/ui/index.js';

const STATUS_TEXT = {
  waiting: 'Waiting',
  converting: 'Converting HEIC to JPG',
  uploading: 'Uploading',
  processing: 'Processing',
};

/** @param {{ item: import('./usePhotoUploads.js').QueueItem }} props */
function Progress({ item }) {
  const percent = Math.round(item.progress * 100);
  return (
    <div className="flex flex-col gap-1">
      <div
        role="progressbar"
        aria-label={`${item.name} upload`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-1 overflow-hidden rounded-full bg-surface-2"
      >
        <div
          className="h-full bg-accent transition-[width] duration-(--duration-fast)"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="text-meta text-fg-muted">
        {STATUS_TEXT[item.status]}
        {item.status === 'uploading' && ` ${percent}%`}
      </p>
    </div>
  );
}

/**
 * Files on their way up: thumbnail, progress or error, retry and dismiss.
 * @param {{ items: import('./usePhotoUploads.js').QueueItem[], onRetry: (key: number) => void,
 *   onDismiss: (key: number) => void }} props
 */
export function PhotoQueue({ items, onRetry, onDismiss }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-col gap-3" aria-label="Uploads" data-testid="photo-queue">
      {items.map((item) => (
        <li
          key={item.key}
          className="flex items-center gap-3 rounded-sm border border-hairline p-3"
          data-testid={`photo-queue-item-${item.key}`}
        >
          <div className="flex aspect-4/3 w-20 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-surface-2">
            {item.previewUrl ? (
              <img src={item.previewUrl} alt="" className="size-full object-cover" />
            ) : (
              <ImageIcon aria-hidden="true" className="size-5 text-fg-subtle" />
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="truncate text-sm font-semibold">{item.name}</p>
            {item.status === 'failed' ? (
              <p role="alert" className="flex items-start gap-1 text-meta text-danger">
                <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                <span data-testid={`photo-queue-error-${item.key}`}>{item.error}</span>
              </p>
            ) : (
              <Progress item={item} />
            )}
          </div>
          {item.status === 'failed' && item.retryable && (
            <IconButton
              label={`Try ${item.name} again`}
              onClick={() => onRetry(item.key)}
              data-testid={`photo-queue-retry-${item.key}`}
            >
              <RotateCcw aria-hidden="true" className="size-4" />
            </IconButton>
          )}
          {item.status === 'failed' && (
            <IconButton
              label={`Dismiss ${item.name}`}
              onClick={() => onDismiss(item.key)}
              data-testid={`photo-queue-dismiss-${item.key}`}
            >
              <X aria-hidden="true" className="size-4" />
            </IconButton>
          )}
        </li>
      ))}
    </ul>
  );
}
