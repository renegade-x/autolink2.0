/**
 * File storage behind a small interface (ARCHITECTURE 6.7): local disk now,
 * object storage later by swapping this file only.
 */
import { constants } from 'node:fs';
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { getEnv } from '../config/env.js';
import { logger } from './logger.js';

export const UPLOADS_URL_PREFIX = '/uploads/';

/**
 * Creates the upload folder if needed and checks the API can write to it, so a missing
 * or read-only volume stops the start-up instead of failing every photo upload (S6).
 * @param {string} dir
 * @throws {Error} when the folder cannot be created or written
 */
export async function assertUploadDirWritable(dir) {
  try {
    await mkdir(dir, { recursive: true });
    await access(dir, constants.W_OK);
  } catch (error) {
    throw new Error(`UPLOAD_DIR ${dir} is not writable (${error.code ?? error.message}).`, {
      cause: error,
    });
  }
}

/** Keys are relative POSIX paths of plain segments: no "..", no absolute paths. */
const SAFE_KEY = /^(?:[A-Za-z0-9_-][A-Za-z0-9._-]*\/)*[A-Za-z0-9_-][A-Za-z0-9._-]*$/;

function assertSafeKey(key) {
  if (!SAFE_KEY.test(key) || key.split('/').includes('..')) {
    throw new Error(`Unsafe storage key "${key}"`);
  }
}

/**
 * @param {string} rootDir absolute directory served at /uploads
 */
export function createLocalStorage(rootDir) {
  const fullPath = (key) => {
    assertSafeKey(key);
    return path.join(rootDir, ...key.split('/'));
  };

  return {
    /** @param {string} key @param {Buffer} data */
    async save(key, data) {
      const target = fullPath(key);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, data);
    },

    /** Deletes a file; a missing file is fine (already gone). @param {string} key */
    async remove(key) {
      await rm(fullPath(key), { force: true });
    },

    /** Public URL for a key. @param {string} key */
    url(key) {
      assertSafeKey(key);
      return `${UPLOADS_URL_PREFIX}${key}`;
    },

    /** The key behind a URL from url(), or null for anything else. @param {string | null} url */
    keyFromUrl(url) {
      if (!url?.startsWith(UPLOADS_URL_PREFIX)) return null;
      const key = url.slice(UPLOADS_URL_PREFIX.length);
      return SAFE_KEY.test(key) ? key : null;
    },
  };
}

/** @type {ReturnType<typeof createLocalStorage> | undefined} */
let storage;

/** The app's storage, rooted at UPLOAD_DIR. */
export function getStorage() {
  storage ??= createLocalStorage(getEnv().UPLOAD_DIR);
  return storage;
}

/**
 * Stores a processed file, records its URL with `record`, then deletes the file it
 * replaced. If recording fails or finds nothing to update, the new file is removed.
 * A leftover old file wastes disk but breaks nothing, so failing to delete it is
 * only logged.
 * @template T
 * @param {{ key: string, data: Buffer,
 *   record: (url: string) => Promise<{ value: T, previousUrl: string | null } | null> }} input
 * @returns {Promise<T | null>} null when there was nothing to update
 */
export async function replaceStoredFile({ key, data, record }) {
  const store = getStorage();
  await store.save(key, data);
  let outcome;
  try {
    outcome = await record(store.url(key));
  } catch (error) {
    await store.remove(key);
    throw error;
  }
  if (!outcome) {
    await store.remove(key);
    return null;
  }
  const oldKey = store.keyFromUrl(outcome.previousUrl);
  if (oldKey) {
    try {
      await store.remove(oldKey);
    } catch (error) {
      logger.warn({ err: error, key: oldKey }, 'Could not delete replaced file');
    }
  }
  return outcome.value;
}
