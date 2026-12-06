/**
 * Car photos (PRD 5.4): upload with per-file results, reorder, set cover, delete.
 * The first photo is always the cover. Files are written before the database
 * rows and removed again if the rows are not kept.
 */
import { randomUUID } from 'node:crypto';

import { LIMITS, VEHICLE_STATUSES } from '@autolink/shared';

import { withTransaction } from '../../db/tx.js';
import { conflict, notFound, unprocessable } from '../../lib/AppError.js';
import { detectImageType, toVehicleWebps } from '../../lib/images.js';
import { logger } from '../../lib/logger.js';
import { getStorage } from '../../lib/storage.js';
import * as imageRepo from './vehicleImages.repository.js';
import { assertEditable, loadOwnVehicle } from './vehicles.access.js';
import { toDetail } from './vehicles.detail.js';
import * as repo from './vehicles.repository.js';

/** @typedef {{ index: number, name: string, message: string }} FileError */

const MAX = LIMITS.PHOTOS.max;
const PHOTO_MESSAGES = Object.freeze({
  type: 'This file is not a JPG, PNG, WebP or AVIF image.',
  unreadable: 'This image could not be read. Try another file.',
  full: `A car can have up to ${MAX} photos. Remove one to add another.`,
  none: 'Choose at least one photo to upload.',
});

/** Removes files quietly: a leftover file wastes disk but breaks nothing. */
async function removeKeys(keys) {
  const storage = getStorage();
  for (const key of keys) {
    try {
      await storage.remove(key);
    } catch (error) {
      logger.warn({ err: error, key }, 'Could not delete photo file');
    }
  }
}

const allKeys = (images) => images.flatMap((image) => Object.values(image.keys));

/**
 * Checks and converts each file; stores the WebP files of the good ones.
 * @param {string} vehicleId
 * @param {{ buffer: Buffer, originalname: string }[]} files
 */
async function processFiles(vehicleId, files) {
  const storage = getStorage();
  const ready = [];
  const errors = [];
  // One at a time: each photo is decoded at full size, so this bounds memory.
  for (const [index, file] of files.entries()) {
    const name = file.originalname;
    if (!(await detectImageType(file.buffer))) {
      errors.push({ index, name, message: PHOTO_MESSAGES.type });
      continue;
    }
    let processed;
    try {
      processed = await toVehicleWebps(file.buffer);
    } catch {
      // sharp rejects corrupt or truncated images; that is the file's problem, not ours.
      errors.push({ index, name, message: PHOTO_MESSAGES.unreadable });
      continue;
    }
    const id = randomUUID();
    const keys = {};
    for (const { width, data } of processed.files) {
      keys[width] = `vehicles/${vehicleId}/${id}-${width}.webp`;
      await storage.save(keys[width], data);
    }
    ready.push({
      index,
      name,
      id,
      vehicleId,
      keys,
      width: processed.width,
      height: processed.height,
    });
  }
  return { ready, errors };
}

/**
 * Adds photos after the existing ones. Files that fail (type, unreadable, over the
 * limit) are reported one by one; the rest are kept. All failing → 422.
 * @param {string} userId
 * @param {string} vehicleId
 * @param {{ buffer: Buffer, originalname: string }[]} files
 * @returns {Promise<{ vehicle: object, added: string[], errors: FileError[] }>} added: new
 *   photo ids in file order
 */
export async function addVehicleImages(userId, vehicleId, files) {
  if (files.length === 0) {
    throw unprocessable(PHOTO_MESSAGES.none, [{ path: 'photos', message: PHOTO_MESSAGES.none }]);
  }
  const { vehicle } = await loadOwnVehicle(userId, vehicleId);
  assertEditable(vehicle);
  if ((await imageRepo.listImages(vehicleId)).length >= MAX) {
    throw unprocessable(PHOTO_MESSAGES.full, [{ path: 'photos', message: PHOTO_MESSAGES.full }]);
  }

  const { ready, errors } = await processFiles(vehicleId, files);
  const rejected = [];
  let detail;
  try {
    detail = await withTransaction(async (client) => {
      // The row lock serialises uploads to one car, so positions never collide.
      const locked = await repo.findVehicle(vehicleId, { lock: true }, client);
      assertEditable(locked);
      let count = (await imageRepo.listImages(vehicleId, client)).length;
      for (const image of ready) {
        if (count >= MAX) {
          rejected.push(image);
          continue;
        }
        await imageRepo.insertImage({ ...image, position: count }, client);
        count += 1;
      }
      return toDetail(locked, client);
    });
  } catch (error) {
    await removeKeys(allKeys(ready));
    throw error;
  }
  await removeKeys(allKeys(rejected));
  errors.push(
    ...rejected.map(({ index, name }) => ({ index, name, message: PHOTO_MESSAGES.full })),
  );
  errors.sort((a, b) => a.index - b.index);

  if (rejected.length === ready.length) {
    const details = errors.map(({ index, message }) => ({ path: `photos.${index}`, message }));
    throw unprocessable(
      errors.length === 1 ? errors[0].message : 'None of the photos could be added.',
      details,
    );
  }
  const added = ready.filter((image) => !rejected.includes(image)).map((image) => image.id);
  return { vehicle: detail, added, errors };
}

/**
 * Runs a photo change on the locked, editable car and returns the updated car.
 * @param {(ctx: { vehicle: object, images: import('./vehicleImages.repository.js').VehicleImage[],
 *   client: import('pg').PoolClient }) => Promise<unknown>} change
 */
function changePhotos(userId, vehicleId, change) {
  return withTransaction(async (client) => {
    const { vehicle } = await loadOwnVehicle(userId, vehicleId, { lock: true }, client);
    assertEditable(vehicle);
    const images = await imageRepo.listImages(vehicleId, client);
    await change({ vehicle, images, client });
    return toDetail(vehicle, client);
  });
}

/**
 * New order for every photo of the car; the first becomes the cover.
 * @param {string[]} imageIds
 */
export function reorderVehicleImages(userId, vehicleId, imageIds) {
  return changePhotos(userId, vehicleId, async ({ images, client }) => {
    const current = new Set(images.map((image) => image.id));
    if (imageIds.length !== current.size || !imageIds.every((id) => current.has(id))) {
      const message = 'Send every photo of this car once, in the new order.';
      throw unprocessable(message, [{ path: 'imageIds', message }]);
    }
    await imageRepo.applyOrder(vehicleId, imageIds, client);
  });
}

/** Moves a photo to the front, which makes it the cover. */
export function setVehicleCover(userId, vehicleId, imageId) {
  return changePhotos(userId, vehicleId, async ({ images, client }) => {
    if (!images.some((image) => image.id === imageId)) throw notFound('Photo not found.');
    const rest = images.filter((image) => image.id !== imageId).map((image) => image.id);
    await imageRepo.applyOrder(vehicleId, [imageId, ...rest], client);
  });
}

/**
 * Deletes a photo and its files; the next photo moves up (and may become the cover).
 * A live car keeps at least one photo.
 */
export async function deleteVehicleImage(userId, vehicleId, imageId) {
  let removed;
  const vehicle = await changePhotos(
    userId,
    vehicleId,
    async ({ vehicle: car, images, client }) => {
      if (!images.some((image) => image.id === imageId)) throw notFound('Photo not found.');
      if (car.status === VEHICLE_STATUSES.ACTIVE && images.length <= LIMITS.PHOTOS.min) {
        throw conflict(
          'A live car needs at least one photo. Add another photo first, or pause the car.',
          'LAST_PHOTO',
        );
      }
      removed = await imageRepo.deleteImage(vehicleId, imageId, client);
      const rest = images.filter((image) => image.id !== imageId).map((image) => image.id);
      await imageRepo.applyOrder(vehicleId, rest, client);
    },
  );
  await removeKeys(allKeys([removed]));
  return vehicle;
}

/**
 * Swaps one photo's files for a new upload, keeping its place (and cover) in the
 * order. The old files are deleted once the new ones are recorded.
 * @param {{ buffer: Buffer, originalname: string } | undefined} file
 */
export async function replaceVehicleImage(userId, vehicleId, imageId, file) {
  if (!file) {
    throw unprocessable(PHOTO_MESSAGES.none, [{ path: 'photo', message: PHOTO_MESSAGES.none }]);
  }
  const { vehicle } = await loadOwnVehicle(userId, vehicleId);
  assertEditable(vehicle);
  const { ready, errors } = await processFiles(vehicleId, [file]);
  if (errors.length > 0) {
    throw unprocessable(errors[0].message, [{ path: 'photo', message: errors[0].message }]);
  }
  const [image] = ready;
  let old;
  let detail;
  try {
    detail = await withTransaction(async (client) => {
      const locked = await repo.findVehicle(vehicleId, { lock: true }, client);
      assertEditable(locked);
      old = await imageRepo.replaceImageFiles(vehicleId, imageId, image, client);
      if (!old) throw notFound('Photo not found.');
      return toDetail(locked, client);
    });
  } catch (error) {
    await removeKeys(allKeys(ready));
    throw error;
  }
  await removeKeys(allKeys([old]));
  return detail;
}
