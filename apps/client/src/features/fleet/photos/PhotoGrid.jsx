import { ArrowLeft, ArrowRight, RefreshCw, Star, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';

import { Button, IconButton, Modal } from '../../../components/ui/index.js';
import { PHOTO_SIZES, srcSet } from '../../../lib/images.js';
import { PHOTO_ACCEPT } from './photoFiles.js';

/** `ids` with the one at `from` moved to `to`. */
export function moveId(ids, from, to) {
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/**
 * The car's photos in order. The first is the cover. Reorder by dragging or with the
 * arrow buttons; set cover, replace or remove each one.
 * @param {{ images: Record<string, any>[], busy: boolean,
 *   onReorder: (ids: string[]) => void, onSetCover: (id: string) => void,
 *   onRemove: (id: string) => void, onReplace: (id: string, file: File) => void }} props
 */
export function PhotoGrid({ images, busy, onReorder, onSetCover, onRemove, onReplace }) {
  const [dragging, setDragging] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const replaceInput = useRef(null);
  const replacing = useRef(null);
  const ids = images.map((image) => image.id);

  const move = (from, to) => onReorder(moveId(ids, from, to));
  const onDrop = (index) => {
    const from = ids.indexOf(dragging);
    setDragging(null);
    if (from !== -1 && from !== index) move(from, index);
  };
  const pickReplacement = (id) => {
    replacing.current = id;
    replaceInput.current?.click();
  };

  return (
    <>
      <ol className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4" data-testid="photo-grid">
        {images.map((image, index) => {
          const label = `Photo ${index + 1}`;
          return (
            <li
              key={image.id}
              draggable={!busy}
              onDragStart={() => setDragging(image.id)}
              onDragEnd={() => setDragging(null)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => onDrop(index)}
              className={`flex flex-col overflow-hidden rounded-md border bg-surface-1 ${
                dragging === image.id ? 'border-accent opacity-60' : 'border-hairline'
              }`}
              data-testid={`photo-${index}`}
            >
              <div className="relative aspect-4/3 overflow-hidden bg-surface-2">
                <img
                  src={image.urls[400]}
                  srcSet={srcSet(image.urls)}
                  sizes={PHOTO_SIZES.thumb}
                  alt={label}
                  className="size-full cursor-grab object-cover"
                  draggable={false}
                />
                {index === 0 && (
                  <span
                    className="absolute top-2 left-2 rounded-sm bg-scrim px-2 py-0.5 text-meta font-bold text-on-photo"
                    data-testid="photo-cover-badge"
                  >
                    Cover
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1 p-1">
                <div className="flex">
                  <IconButton
                    label={`Move ${label} earlier`}
                    disabled={busy || index === 0}
                    onClick={() => move(index, index - 1)}
                    data-testid={`photo-${index}-earlier`}
                  >
                    <ArrowLeft aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={`Move ${label} later`}
                    disabled={busy || index === images.length - 1}
                    onClick={() => move(index, index + 1)}
                    data-testid={`photo-${index}-later`}
                  >
                    <ArrowRight aria-hidden="true" />
                  </IconButton>
                </div>
                <div className="flex">
                  {index > 0 && (
                    <IconButton
                      label={`Make ${label} the cover`}
                      disabled={busy}
                      onClick={() => onSetCover(image.id)}
                      data-testid={`photo-${index}-cover`}
                    >
                      <Star aria-hidden="true" />
                    </IconButton>
                  )}
                  <IconButton
                    label={`Replace ${label}`}
                    disabled={busy}
                    onClick={() => pickReplacement(image.id)}
                    data-testid={`photo-${index}-replace`}
                  >
                    <RefreshCw aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={`Remove ${label}`}
                    disabled={busy}
                    onClick={() => setConfirming(image.id)}
                    data-testid={`photo-${index}-remove`}
                  >
                    <Trash2 aria-hidden="true" />
                  </IconButton>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <input
        ref={replaceInput}
        type="file"
        accept={PHOTO_ACCEPT}
        hidden
        name="photo-replace"
        data-testid="photo-replace-input"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file && replacing.current) onReplace(replacing.current, file);
        }}
      />
      <Modal
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        title="Remove this photo?"
        description="It is deleted for good. You can upload it again later."
        data-testid="photo-remove-dialog"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setConfirming(null)}
              data-testid="photo-remove-cancel"
            >
              Keep photo
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                onRemove(confirming);
                setConfirming(null);
              }}
              data-testid="photo-remove-confirm"
            >
              Remove photo
            </Button>
          </>
        }
      />
    </>
  );
}
