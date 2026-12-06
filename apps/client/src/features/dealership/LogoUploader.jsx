import { ACCEPTED_IMAGE_TYPES, LIMITS } from '@autolink/shared';
import { ImageUp } from 'lucide-react';
import { useId, useRef, useState } from 'react';

import { Button, monogram, useToast } from '../../components/ui/index.js';
import { errorMessage } from '../../lib/api.js';
import { useUploadLogo } from './useDealership.js';

const MAX_MB = LIMITS.PHOTO_MAX_BYTES / (1024 * 1024);

/**
 * Checked in the browser first; the server checks the real type again.
 * @param {File} file
 * @returns {string | null} what is wrong, or null
 */
export function logoFileProblem(file) {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return 'Use a JPG, PNG, WebP or AVIF image.';
  if (file.size > LIMITS.PHOTO_MAX_BYTES) return `Use an image of ${MAX_MB} MB or less.`;
  return null;
}

/**
 * Current logo (or monogram) and a button to replace it.
 * @param {{ dealership: Record<string, any> }} props
 */
export function LogoUploader({ dealership }) {
  const inputRef = useRef(null);
  const hintId = useId();
  const upload = useUploadLogo();
  const toast = useToast();
  const [problem, setProblem] = useState(null);

  const onPick = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const issue = logoFileProblem(file);
    setProblem(issue);
    if (issue) return;
    upload.mutate(file, {
      onSuccess: () => toast.success('Logo updated.'),
      onError: (error) => setProblem(errorMessage(error)),
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-5" data-testid="logo-uploader">
      {dealership.logoUrl ? (
        <img
          src={dealership.logoUrl}
          alt={`${dealership.businessName ?? 'Dealership'} logo`}
          className="size-20 rounded-sm border border-hairline bg-surface-2 object-contain"
          data-testid="logo-preview"
        />
      ) : (
        <span
          aria-hidden="true"
          className="font-wide inline-flex size-20 items-center justify-center rounded-sm bg-surface-3 text-h2-sm font-bold text-fg-muted"
        >
          {monogram(dealership.businessName ?? 'AutoLink')}
        </span>
      )}
      <div className="flex flex-col gap-2">
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES.join(',')}
          className="sr-only"
          id="dealership-logo"
          name="logo"
          tabIndex={-1}
          aria-describedby={hintId}
          onChange={onPick}
          data-testid="logo-input"
        />
        <Button
          variant="secondary"
          size="sm"
          loading={upload.isPending}
          onClick={() => inputRef.current?.click()}
          data-testid="logo-upload"
        >
          <ImageUp aria-hidden="true" className="size-4" />
          {dealership.logoUrl ? 'Replace logo' : 'Upload logo'}
        </Button>
        <p id={hintId} className="text-meta text-fg-muted">
          Square works best. JPG, PNG, WebP or AVIF, up to {MAX_MB} MB.
        </p>
        {problem && (
          <p role="alert" className="text-meta text-danger" data-testid="logo-error">
            {problem}
          </p>
        )}
      </div>
    </div>
  );
}
