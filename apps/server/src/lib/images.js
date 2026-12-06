/**
 * Image checks and processing with sharp (ARCHITECTURE 6.7). The original upload
 * is never stored or served: everything is re-encoded to WebP without metadata.
 */
import { ACCEPTED_IMAGE_TYPES, AVATAR_SIZE, IMAGE_WIDTHS, LOGO_SIZE } from '@autolink/shared';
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

/**
 * Car photo at each width in IMAGE_WIDTHS (never enlarged): auto-oriented, metadata
 * (EXIF, GPS) stripped, WebP. Sharp drops metadata unless asked to keep it.
 * @param {Buffer} buffer an image that passed detectImageType
 * @returns {Promise<{ width: number, height: number,
 *   files: { width: number, data: Buffer }[] }>} width and height of the largest file
 */
export async function toVehicleWebps(buffer) {
  const files = [];
  let largest = { width: 0, height: 0 };
  for (const width of IMAGE_WIDTHS) {
    const { data, info } = await sharp(buffer)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer({ resolveWithObject: true });
    files.push({ width, data });
    largest = { width: info.width, height: info.height };
  }
  return { ...largest, files };
}
