/**
 * Demo car photos: one real photo per model in `db/seed/photos/<model key>.webp`
 * (sources and licences in `photos/CREDITS.md`), resized once per model and written to
 * every image key that uses it.
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import sharp from 'sharp';

import { IMAGE_WIDTHS } from '@autolink/shared';

export const PHOTO_SIZE = Object.freeze({ width: 1600, height: 1200 });

const PHOTOS_DIR = path.join(import.meta.dirname, 'photos');

// Lower than uploads (80): demo photos are the LCP image on results and car pages, and
// quality 70 with effort 6 saves about a quarter of the bytes with no visible loss.
const SEED_WEBP = Object.freeze({ quality: 70, effort: 6, smartSubsample: true });

/**
 * @param {string} modelKey
 * @returns {Promise<Map<number, Buffer>>} WebP buffers by width
 */
async function renderModel(modelKey) {
  const source = path.join(PHOTOS_DIR, `${modelKey}.webp`);
  const byWidth = new Map();
  for (const width of IMAGE_WIDTHS) {
    byWidth.set(width, await sharp(source).resize({ width }).webp(SEED_WEBP).toBuffer());
  }
  return byWidth;
}

/**
 * Storage key for one width of an image (ARCHITECTURE 6.7).
 * @param {string} vehicleId
 * @param {string} imageId
 * @param {number} width
 */
export const imageKey = (vehicleId, imageId, width) =>
  `vehicles/${vehicleId}/${imageId}-${width}.webp`;

/**
 * Removes previous demo photos and writes new ones.
 * @param {string} uploadDir
 * @param {{ vehicleId: string, id: string, modelKey: string }[]} images
 */
export async function writeSeedImages(uploadDir, images) {
  const vehiclesDir = path.resolve(uploadDir, 'vehicles');
  await rm(vehiclesDir, { recursive: true, force: true });

  const modelKeys = [...new Set(images.map((image) => image.modelKey))];
  const rendered = new Map(
    await Promise.all(modelKeys.map(async (key) => [key, await renderModel(key)])),
  );

  const dirs = new Set(images.map((image) => path.join(vehiclesDir, image.vehicleId)));
  await Promise.all([...dirs].map((dir) => mkdir(dir, { recursive: true })));

  await Promise.all(
    images.flatMap((image) =>
      IMAGE_WIDTHS.map((width) =>
        writeFile(
          path.resolve(uploadDir, imageKey(image.vehicleId, image.id, width)),
          rendered.get(image.modelKey).get(width),
        ),
      ),
    ),
  );
}
