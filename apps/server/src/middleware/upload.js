import { LIMITS } from '@autolink/shared';
import multer from 'multer';

import { unprocessable } from '../lib/AppError.js';

const MAX_MB = LIMITS.PHOTO_MAX_BYTES / (1024 * 1024);

/** Multer's errors as field errors the client can show next to the input. */
function toUploadError(error, field) {
  const message =
    error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE'
      ? `Images must be ${MAX_MB} MB or smaller.`
      : error instanceof multer.MulterError
        ? error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE'
          ? `Upload at most ${LIMITS.PHOTOS.max} images at a time, in the expected field.`
          : 'Upload images in the expected field.'
        : null;
  return message ? unprocessable(message, [{ path: field, message }]) : error;
}

/**
 * Accepts one image in memory (never written as-is to disk) as req.file.
 * Type is checked later by content, not by the client's claim.
 * @param {string} field form field name
 * @returns {import('express').RequestHandler}
 */
export function singleImage(field) {
  const handler = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: LIMITS.PHOTO_MAX_BYTES, files: 1, fields: 0 },
  }).single(field);
  return (req, res, next) =>
    handler(req, res, (error) => next(error ? toUploadError(error, field) : undefined));
}

/**
 * Accepts up to `max` images in memory as req.files (an empty list when none).
 * @param {string} field form field name
 * @param {number} max
 * @returns {import('express').RequestHandler}
 */
export function imageList(field, max) {
  const handler = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: LIMITS.PHOTO_MAX_BYTES, files: max, fields: 0 },
  }).array(field, max);
  return (req, res, next) =>
    handler(req, res, (error) => next(error ? toUploadError(error, field) : undefined));
}
