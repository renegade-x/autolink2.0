import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { assertUploadDirWritable, createLocalStorage } from '../../src/lib/storage.js';

const root = await mkdtemp(path.join(tmpdir(), 'autolink-storage-'));
const storage = createLocalStorage(root);

afterAll(() => rm(root, { recursive: true, force: true }));

describe('local storage', () => {
  it('saves, maps to a public URL and back, and removes', async () => {
    const key = 'avatars/u1/a.webp';
    await storage.save(key, Buffer.from('x'));
    expect(existsSync(path.join(root, 'avatars', 'u1', 'a.webp'))).toBe(true);
    expect(storage.url(key)).toBe('/uploads/avatars/u1/a.webp');
    expect(storage.keyFromUrl('/uploads/avatars/u1/a.webp')).toBe(key);
    await storage.remove(key);
    await storage.remove(key); // already gone: fine
    expect(existsSync(path.join(root, 'avatars', 'u1', 'a.webp'))).toBe(false);
  });

  it.each(['../escape.webp', 'avatars/../../x', '/abs/path', 'a//b', 'a\\b', '', '.hidden'])(
    'refuses the unsafe key %j',
    async (key) => {
      await expect(storage.save(key, Buffer.from('x'))).rejects.toThrow(/Unsafe storage key/);
    },
  );

  it.each([null, 'https://evil.test/x.webp', '/uploads/../secret', '/other/a.webp'])(
    'keyFromUrl(%j) is null',
    (url) => {
      expect(storage.keyFromUrl(url)).toBeNull();
    },
  );
});

describe('assertUploadDirWritable (S6)', () => {
  it('creates a missing folder', async () => {
    const dir = path.join(root, 'new', 'uploads');
    await assertUploadDirWritable(dir);
    expect(existsSync(dir)).toBe(true);
  });

  it('fails with the folder in the message when it cannot be created', async () => {
    const file = path.join(root, 'a-file');
    await storage.save('a-file', Buffer.from('x'));
    await expect(assertUploadDirWritable(path.join(file, 'uploads'))).rejects.toThrow(
      /^UPLOAD_DIR .*a-file.uploads is not writable/,
    );
  });
});
