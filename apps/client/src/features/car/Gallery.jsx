import { ChevronLeft, ChevronRight, Images } from 'lucide-react';
import { useState } from 'react';

import { Dialog } from '../../components/ui/Dialog.jsx';
import { Button, IconButton } from '../../components/ui/index.js';
import { cn } from '../../lib/cn.js';
import { PHOTO_SIZES, srcSet } from '../../lib/images.js';

/** @param {{ photos: any[], start: number, title: string, onClose: () => void }} props */
function PhotoViewer({ photos, start, title, onClose }) {
  const [index, setIndex] = useState(start);
  const count = photos.length;
  const go = (step) => setIndex((current) => (current + step + count) % count);
  const photo = photos[index];
  return (
    <Dialog
      open
      placement="full"
      onClose={onClose}
      title={title}
      description={`Photo ${index + 1} of ${count}`}
      testId="gallery-viewer"
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') go(1);
        else if (event.key === 'ArrowLeft') go(-1);
      }}
    >
      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        <img
          src={photo.urls[1600]}
          srcSet={srcSet(photo.urls)}
          sizes={PHOTO_SIZES.hero}
          alt={`${title}, photo ${index + 1} of ${count}`}
          className="max-h-full max-w-full rounded-md object-contain"
          data-testid="gallery-viewer-photo"
        />
        {count > 1 && (
          <>
            <IconButton
              label="Previous photo"
              onClick={() => go(-1)}
              className="absolute left-0 bg-scrim text-on-photo"
              data-testid="gallery-viewer-prev"
            >
              <ChevronLeft aria-hidden="true" />
            </IconButton>
            <IconButton
              label="Next photo"
              onClick={() => go(1)}
              className="absolute right-0 bg-scrim text-on-photo"
              data-testid="gallery-viewer-next"
            >
              <ChevronRight aria-hidden="true" />
            </IconButton>
          </>
        )}
      </div>
    </Dialog>
  );
}

/** One photo tile that opens the viewer at its position. */
function Tile({ photo, index, title, onOpen, large = false }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(index)}
      className="group relative size-full overflow-hidden rounded-md bg-surface-2"
      aria-label={`Open photo ${index + 1}`}
      data-testid={`gallery-photo-${index}`}
    >
      <img
        src={photo.urls[large ? 1600 : 800]}
        srcSet={srcSet(photo.urls)}
        sizes={large ? '(min-width: 64rem) 46rem, 100vw' : PHOTO_SIZES.card}
        alt={index === 0 ? title : ''}
        loading={index === 0 ? 'eager' : 'lazy'}
        fetchPriority={index === 0 ? 'high' : undefined}
        className="size-full object-cover transition-transform duration-(--duration-base) motion-safe:group-hover:scale-103"
      />
    </button>
  );
}

/**
 * Cover plus two photos, and every photo full screen with keyboard navigation (PRD 5.6).
 * @param {{ photos: any[], title: string }} props
 */
export function Gallery({ photos, title }) {
  const [viewerAt, setViewerAt] = useState(null);
  if (photos.length === 0) {
    return <div className="aspect-4/3 rounded-md bg-surface-2 lg:aspect-16/9" aria-hidden="true" />;
  }
  const [cover, ...rest] = photos;
  const side = rest.slice(0, 2);
  return (
    <div className="relative" data-testid="gallery">
      <div className={cn('grid gap-3 lg:grid-cols-3', side.length > 0 && 'lg:grid-rows-2')}>
        <div
          className={cn(
            'aspect-4/3',
            side.length > 0 ? 'lg:col-span-2 lg:row-span-2 lg:aspect-auto' : 'lg:col-span-3',
          )}
        >
          <Tile photo={cover} index={0} title={title} onOpen={setViewerAt} large />
        </div>
        {side.map((photo, i) => (
          <div key={photo.id} className="hidden aspect-4/3 lg:block">
            <Tile photo={photo} index={i + 1} title={title} onOpen={setViewerAt} />
          </div>
        ))}
      </div>
      <Button
        variant="secondary"
        size="sm"
        className="absolute right-3 bottom-3 bg-surface-1"
        onClick={() => setViewerAt(0)}
        data-testid="gallery-view-all"
      >
        <Images aria-hidden="true" className="size-4" />
        View all photos ({photos.length})
      </Button>
      {viewerAt !== null && (
        <PhotoViewer
          photos={photos}
          start={viewerAt}
          title={title}
          onClose={() => setViewerAt(null)}
        />
      )}
    </div>
  );
}
