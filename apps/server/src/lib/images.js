/**
 * Image checks and processing with sharp (ARCHITECTURE 6.7). The original upload
 * is never stored or served: everything is re-encoded to WebP without metadata.
 * Phase 7 adds the multi-width vehicle pipeline here.
 */
import { ACCEPTED_IMAGE_TYPES, AVATAR_SIZE, LOGO_SIZE } from '@autolink/shared';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';

const WEBP_QUALITY = 80;

/**
 * The real type from the file's bytes (never the client's Content-Type or name).
 * @param {Buffer} buffer
 * @returns {Promise<string | null>} an accepted MIME type, or null
 */
export async function detectImageType(buffer) {
  const type = await fileTypeFromBuffer(buffer);
  return type && ACCEPTED_IMAGE_TYPES.includes(type.mime) ? type.mime : null;
}

/**
 * Square, centre-cropped avatar: auto-oriented, metadata stripped, WebP.
 * @param {Buffer} buffer an image that passed detectImageType
 * @returns {Promise<Buffer>}
 */
export function toAvatarWebp(buffer) {
  return sharp(buffer)
    .rotate()
    .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: 'cover' })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer();
}

/**
 * Dealership logo: the whole logo fitted inside a square, transparent padding, WebP.
 * @param {Buffer} buffer an image that passed detectImageType
 * @returns {Promise<Buffer>}
 */
export function toLogoWebp(buffer) {
  return sharp(buffer)
    .rotate()
    .resize(LOGO_SIZE, LOGO_SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer();
}
