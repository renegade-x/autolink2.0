/**
 * The photo upload queue (PRD 5.4): one request per file so each has its own
 * progress, error and retry; HEIC converted first; at most two uploads at a time.
 * A file that finishes leaves the queue and appears in the car's photos. Replacing
 * a photo uploads to that photo, which keeps its place in the order.
 */
import { LIMITS } from '@autolink/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { errorMessage, isApiError, uploadWithProgress } from '../../../lib/api.js';
import { convertHeicToJpeg } from '../../../lib/heic.js';
import { queryKeys } from '../../../lib/queryKeys.js';
import { useStoreVehicle } from '../useFleet.js';
import { isHeic, PHOTO_PROBLEMS, photoFileProblem } from './photoFiles.js';

const PARALLEL_UPLOADS = 2;
const REQUEUED = Symbol('requeued');
let nextKey = 0;

/**
 * @typedef {{ key: number, name: string, status: 'waiting' | 'converting' | 'uploading'
 *   | 'processing' | 'failed', progress: number, error: string | null, retryable: boolean,
 *   previewUrl: string | null, replaces: string | null }} QueueItem
 */

/** Client errors (bad type, size, full) will fail again; network and 5xx may not. */
const isRetryable = (error) => !isApiError(error) || error.status === 0 || error.status >= 500;

/**
 * @param {Record<string, any>} vehicle the car being edited (for its id and photo count)
 */
export function usePhotoUploads(vehicle) {
  const [items, setItems] = useState(/** @type {QueueItem[]} */ ([]));
  const storeVehicle = useStoreVehicle();
  const queryClient = useQueryClient();
  // Mutable bookkeeping the UI does not render: files, abort controllers, the wait line.
  const files = useRef(new Map());
  const controllers = useRef(new Map());
  const waiting = useRef([]);
  const running = useRef(0);
  const inFlight = useRef(0);
  const vehicleId = vehicle.id;

  /** Saved photos now (other uploads may have finished since this render). */
  const savedCount = useCallback(
    () => queryClient.getQueryData(queryKeys.vehicle(vehicleId))?.images.length ?? 0,
    [queryClient, vehicleId],
  );

  const update = useCallback((key, patch) => {
    setItems((list) => list.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }, []);

  const finish = useCallback((key) => {
    files.current.delete(key);
    controllers.current.delete(key);
    setItems((list) => {
      const done = list.find((item) => item.key === key);
      if (done?.previewUrl) URL.revokeObjectURL(done.previewUrl);
      return list.filter((item) => item.key !== key);
    });
  }, []);

  const upload = useCallback(
    async (key, replaces) => {
      let file = files.current.get(key);
      const controller = new AbortController();
      controllers.current.set(key, controller);
      try {
        if (isHeic(file)) {
          update(key, { status: 'converting' });
          try {
            file = await convertHeicToJpeg(file);
          } catch {
            update(key, { status: 'failed', error: PHOTO_PROBLEMS.heic, retryable: false });
            return undefined;
          }
          files.current.set(key, file);
          update(key, { previewUrl: URL.createObjectURL(file) });
        }
        // Checked as each upload starts, so a file that fails frees its place. While
        // other uploads may still fail, wait for them instead of giving up.
        if (!replaces && savedCount() + inFlight.current >= LIMITS.PHOTOS.max) {
          if (inFlight.current > 0) {
            waiting.current.unshift({ key, replaces });
            update(key, { status: 'waiting' });
            return REQUEUED;
          }
          update(key, { status: 'failed', error: PHOTO_PROBLEMS.full, retryable: true });
          return undefined;
        }
        inFlight.current += 1;
        update(key, { status: 'uploading', progress: 0, error: null });
        const body = new FormData();
        body.append(replaces ? 'photo' : 'photos', file);
        const base = `/dealer/vehicles/${vehicleId}/images`;
        const result = await uploadWithProgress(replaces ? `${base}/${replaces}` : base, body, {
          method: replaces ? 'PUT' : 'POST',
          signal: controller.signal,
          onProgress: (fraction) =>
            update(key, { progress: fraction, status: fraction >= 1 ? 'processing' : 'uploading' }),
        }).finally(() => {
          inFlight.current -= 1;
        });
        storeVehicle(result.vehicle);
        finish(key);
        return undefined;
      } catch (error) {
        if (error?.name === 'AbortError') return undefined;
        update(key, {
          status: 'failed',
          error: errorMessage(error),
          retryable: isRetryable(error),
        });
        return undefined;
      }
    },
    [vehicleId, update, finish, storeVehicle, savedCount],
  );

  // Up to PARALLEL_UPLOADS workers, each taking files from the line until it is empty.
  const drain = useCallback(async () => {
    running.current += 1;
    try {
      while (waiting.current.length > 0) {
        const { key, replaces } = waiting.current.shift();
        // Put back to wait for the uploads in flight; the worker running those picks it up.
        if ((await upload(key, replaces)) === REQUEUED) break;
      }
    } finally {
      running.current -= 1;
    }
  }, [upload]);

  const enqueue = useCallback(
    (key, replaces) => {
      waiting.current.push({ key, replaces });
      if (running.current < PARALLEL_UPLOADS) drain();
    },
    [drain],
  );

  /**
   * Adds files to the queue; files with a problem show it straight away.
   * @param {File[]} picked
   * @param {{ replaces?: string }} [options] replace this photo with the (single) file
   */
  const add = (picked, { replaces = null } = {}) => {
    const full = !replaces && vehicle.images.length >= LIMITS.PHOTOS.max;
    const added = picked.map((file) => {
      const key = (nextKey += 1);
      const problem = photoFileProblem(file) ?? (full ? PHOTO_PROBLEMS.full : null);
      files.current.set(key, file);
      return {
        key,
        name: file.name,
        status: problem ? 'failed' : 'waiting',
        progress: 0,
        error: problem,
        retryable: false,
        // Browsers cannot show HEIC; its preview appears after conversion.
        previewUrl: problem || isHeic(file) ? null : URL.createObjectURL(file),
        replaces,
      };
    });
    setItems((list) => [...list, ...added]);
    for (const item of added) if (item.status === 'waiting') enqueue(item.key, replaces);
  };

  const retry = (key) => {
    const item = items.find((entry) => entry.key === key);
    update(key, { status: 'waiting', error: null });
    enqueue(key, item?.replaces ?? null);
  };

  // Leaving the page stops uploads still in flight (the leave guard asks first).
  useEffect(() => {
    const inFlight = controllers.current;
    return () => {
      for (const controller of inFlight.values()) controller.abort();
    };
  }, []);

  return {
    items,
    add,
    retry,
    dismiss: finish,
    busy: items.some((item) => item.status !== 'failed'),
  };
}
