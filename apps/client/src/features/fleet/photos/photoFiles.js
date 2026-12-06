/**
 * Browser-side photo checks (PRD 5.4). The server checks the real type again by
 * content; these only save a slow, doomed upload.
 */
import { ACCEPTED_IMAGE_TYPES, CONVERTIBLE_IMAGE_TYPES, LIMITS } from '@autolink/shared';

const MAX_MB = LIMITS.PHOTO_MAX_BYTES / (1024 * 1024);
// Some browsers (Chrome on Windows) give HEIC files no MIME type, so check the name too.
const HEIC_NAME = /\.(heic|heif)$/i;

/** What the file picker offers. */
export const PHOTO_ACCEPT = [
  ...ACCEPTED_IMAGE_TYPES,
  ...CONVERTIBLE_IMAGE_TYPES,
  '.heic',
  '.heif',
].join(',');

export const PHOTO_PROBLEMS = Object.freeze({
  type: 'Use a JPG, PNG, WebP, AVIF or HEIC photo.',
  size: `Use a photo of ${MAX_MB} MB or less.`,
  full: `A car can have up to ${LIMITS.PHOTOS.max} photos. Remove one to add another.`,
  heic: 'This HEIC photo could not be converted. Export it as JPG and try again.',
});

/** @param {File} file */
export const isHeic = (file) =>
  CONVERTIBLE_IMAGE_TYPES.includes(file.type) || HEIC_NAME.test(file.name);

/**
 * @param {File} file
 * @returns {string | null} what is wrong, or null
 */
export function photoFileProblem(file) {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type) && !isHeic(file)) return PHOTO_PROBLEMS.type;
  if (file.size > LIMITS.PHOTO_MAX_BYTES) return PHOTO_PROBLEMS.size;
  return null;
}
