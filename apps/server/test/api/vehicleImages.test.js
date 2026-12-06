import { existsSync } from 'node:fs';
import { readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';

import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../src/app.js';
import { getEnv } from '../../src/config/env.js';
import { truncateAllTables } from '../../src/db/migrate.js';
import { closePool } from '../../src/db/pool.js';
import { signedInAgent } from '../helpers/api.js';
import {
  connectTestDb,
  insertDealership,
  insertVehicle,
  insertVehicleImage,
} from '../helpers/db.js';

const app = createApp();
const PHOTO_MESSAGES = {
  type: 'This file is not a JPG, PNG, WebP or AVIF image.',
  full: 'A car can have up to 10 photos. Remove one to add another.',
};
const uploadDir = getEnv().UPLOAD_DIR;
/** @type {import('pg').Client} */
let db;

const solid = (width, height) =>
  sharp({ create: { width, height, channels: 3, background: '#3A6EA5' } });
const jpeg = (width = 2000, height = 1500) => solid(width, height).jpeg().toBuffer();
const png = (width = 1200, height = 900) => solid(width, height).png().toBuffer();
const webp = (width = 1200, height = 900) => solid(width, height).webp().toBuffer();

/** Read through a buffer: sharp keeps files opened by path open (locks them on Windows). */
const metadataOf = async (url) =>
  sharp(await readFile(path.join(uploadDir, url.replace(/^\/uploads\//, '')))).metadata();

const filesOf = async (vehicleId) => {
  const dir = path.join(uploadDir, 'vehicles', vehicleId);
  return existsSync(dir) ? (await readdir(dir)).sort() : [];
};

/** A signed-in dealer with a complete dealership and one car of theirs. */
async function dealerWithCar(carOverrides = {}) {
  const { agent, user } = await signedInAgent(app, db, { role: 'dealer' });
  const dealership = await insertDealership(db, { user_id: user.id });
  const car = await insertVehicle(db, {
    dealership_id: dealership.id,
    status: 'draft',
    ...carOverrides,
  });
  return { agent, car, base: `/api/dealer/vehicles/${car.id}` };
}

/** Uploads files ([buffer, name] pairs) in one request. */
function upload(agent, base, files) {
  const request = agent.post(`${base}/images`);
  for (const [buffer, name] of files) request.attach('photos', buffer, name);
  return request;
}

const coverRows = async (vehicleId) =>
  (
    await db.query('SELECT id, position FROM vehicle_images WHERE vehicle_id = $1 AND is_cover', [
      vehicleId,
    ])
  ).rows;

beforeAll(async () => {
  db = await connectTestDb();
});
beforeEach(async () => {
  await truncateAllTables(db);
  await rm(uploadDir, { recursive: true, force: true });
});
afterAll(async () => {
  await db.end();
  await closePool();
  await rm(uploadDir, { recursive: true, force: true });
});

describe('POST /api/dealer/vehicles/:id/images', () => {
  it('stores three WebP widths and makes the first photo the cover', async () => {
    const { agent, car, base } = await dealerWithCar();
    const res = await upload(agent, base, [[await jpeg(), 'front.jpg']]).expect(201);

    expect(res.body.errors).toEqual([]);
    const [image] = res.body.vehicle.images;
    expect(image).toMatchObject({ position: 0, isCover: true, width: 1600, height: 1200 });
    expect(res.body.vehicle.coverUrl).toBe(image.urls[400]);
    for (const width of [400, 800, 1600]) {
      expect(await metadataOf(image.urls[width])).toMatchObject({ format: 'webp', width });
    }
    expect(await filesOf(car.id)).toHaveLength(3);
  });

  it('never enlarges a small photo', async () => {
    const { agent, base } = await dealerWithCar();
    const res = await upload(agent, base, [[await png(600, 450), 'small.png']]).expect(201);
    const [image] = res.body.vehicle.images;
    expect(image).toMatchObject({ width: 600, height: 450 });
    expect(await metadataOf(image.urls[1600])).toMatchObject({ width: 600 });
  });

  it('auto-rotates and strips metadata, including GPS', async () => {
    const { agent, base } = await dealerWithCar();
    // Stored 1200×800 landscape, EXIF says "rotate 90°" and carries a location.
    const phone = await solid(1200, 800)
      .withExif({ IFD0: { Make: 'TestPhone' }, IFD3: { GPSLatitudeRef: 'N' } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    expect(await sharp(phone).metadata()).toMatchObject({
      orientation: 6,
      exif: expect.any(Buffer),
    });

    const res = await upload(agent, base, [[phone, 'IMG_0001.jpg']]).expect(201);
    const [image] = res.body.vehicle.images;
    expect(image).toMatchObject({ width: 800, height: 1200 });
    for (const width of [400, 800, 1600]) {
      const meta = await metadataOf(image.urls[width]);
      expect(meta.exif).toBeUndefined();
      expect(meta.orientation).toBeUndefined();
    }
  });

  it('rejects a file that is not an image by content, even named .jpg', async () => {
    const { agent, car, base } = await dealerWithCar();
    const res = await agent
      .post(`${base}/images`)
      .attach('photos', Buffer.from('<script>alert(1)</script>'), {
        filename: 'photo.jpg',
        contentType: 'image/jpeg',
      })
      .expect(422);
    expect(res.body.details).toEqual([{ path: 'photos.0', message: PHOTO_MESSAGES.type }]);
    expect(await filesOf(car.id)).toEqual([]);
    expect((await db.query('SELECT 1 FROM vehicle_images')).rowCount).toBe(0);
  });

  it('keeps the good files when one in the batch is bad', async () => {
    const { agent, base } = await dealerWithCar();
    const res = await upload(agent, base, [
      [await png(), 'one.png'],
      [Buffer.from('not an image'), 'two.jpg'],
      [await webp(), 'three.webp'],
    ]).expect(201);
    expect(res.body.errors).toEqual([{ index: 1, name: 'two.jpg', message: PHOTO_MESSAGES.type }]);
    expect(res.body.vehicle.images.map((image) => image.position)).toEqual([0, 1]);
    expect(res.body.added).toEqual(res.body.vehicle.images.map((image) => image.id));
  });

  it('rejects the 11th photo and removes its files', async () => {
    const { agent, car, base } = await dealerWithCar();
    for (let position = 0; position < 9; position += 1) {
      await insertVehicleImage(db, car.id, { position, is_cover: position === 0 });
    }
    const res = await upload(agent, base, [
      [await png(), 'tenth.png'],
      [await png(), 'eleventh.png'],
    ]).expect(201);
    expect(res.body.vehicle.photoCount).toBe(10);
    expect(res.body.errors).toEqual([
      { index: 1, name: 'eleventh.png', message: PHOTO_MESSAGES.full },
    ]);
    expect(await filesOf(car.id)).toHaveLength(3);

    const full = await upload(agent, base, [[await png(), 'more.png']]).expect(422);
    expect(full.body.error).toBe(PHOTO_MESSAGES.full);
  });

  it('gives each of several simultaneous uploads its own position', async () => {
    const { agent, car, base } = await dealerWithCar();
    const files = await Promise.all([jpeg(), png(), webp(), jpeg()]);
    const results = await Promise.all(
      files.map((buffer, i) => upload(agent, base, [[buffer, `p${i}.img`]])),
    );
    expect(results.map((res) => res.status)).toEqual([201, 201, 201, 201]);
    const { rows } = await db.query(
      'SELECT position FROM vehicle_images WHERE vehicle_id = $1 ORDER BY position',
      [car.id],
    );
    expect(rows.map((row) => row.position)).toEqual([0, 1, 2, 3]);
    expect(await coverRows(car.id)).toHaveLength(1);
  });

  it('asks for at least one file', async () => {
    const { agent, base } = await dealerWithCar();
    const res = await agent.post(`${base}/images`).expect(422);
    expect(res.body.details[0].path).toBe('photos');
  });

  it('refuses photos for an archived car', async () => {
    const { agent, base } = await dealerWithCar({ status: 'archived' });
    const res = await upload(agent, base, [[await png(), 'a.png']]).expect(409);
    expect(res.body.code).toBe('VEHICLE_READ_ONLY');
  });

  it('lets a complete draft be published once it has a photo', async () => {
    const { agent, base } = await dealerWithCar();
    const blocked = await agent.post(`${base}/publish`).expect(422);
    expect(blocked.body.details.map((d) => d.path)).toEqual(['photos']);
    await upload(agent, base, [[await jpeg(), 'front.jpg']]).expect(201);
    const res = await agent.post(`${base}/publish`).expect(200);
    expect(res.body.vehicle.status).toBe('active');
  });
});

describe('ordering, cover and delete', () => {
  /** A draft with three uploaded photos; ids in upload order. */
  async function carWithThreePhotos(carOverrides) {
    const setup = await dealerWithCar(carOverrides);
    const res = await upload(setup.agent, setup.base, [
      [await png(), 'a.png'],
      [await png(), 'b.png'],
      [await png(), 'c.png'],
    ]).expect(201);
    return { ...setup, ids: res.body.vehicle.images.map((image) => image.id) };
  }

  it('reorders and keeps exactly one cover, the first photo', async () => {
    const { agent, car, base, ids } = await carWithThreePhotos();
    const res = await agent
      .patch(`${base}/images/order`)
      .send({ imageIds: [ids[2], ids[0], ids[1]] })
      .expect(200);
    expect(res.body.vehicle.images.map((image) => [image.id, image.isCover])).toEqual([
      [ids[2], true],
      [ids[0], false],
      [ids[1], false],
    ]);
    expect(await coverRows(car.id)).toEqual([{ id: ids[2], position: 0 }]);
  });

  it('refuses an order that leaves out or adds photos', async () => {
    const { agent, base, ids } = await carWithThreePhotos();
    await agent
      .patch(`${base}/images/order`)
      .send({ imageIds: ids.slice(0, 2) })
      .expect(422);
    await agent
      .patch(`${base}/images/order`)
      .send({ imageIds: [...ids.slice(0, 2), crypto.randomUUID()] })
      .expect(422);
    await agent
      .patch(`${base}/images/order`)
      .send({ imageIds: [ids[0], ids[0], ids[1]] })
      .expect(422);
  });

  it('sets a cover by moving it to the front', async () => {
    const { agent, car, base, ids } = await carWithThreePhotos();
    const res = await agent.patch(`${base}/images/${ids[2]}/cover`).expect(200);
    expect(res.body.vehicle.images.map((image) => image.id)).toEqual([ids[2], ids[0], ids[1]]);
    expect(await coverRows(car.id)).toEqual([{ id: ids[2], position: 0 }]);
  });

  it('deletes a photo and its files; the next one becomes the cover', async () => {
    const { agent, car, base, ids } = await carWithThreePhotos();
    const res = await agent.delete(`${base}/images/${ids[0]}`).expect(200);
    expect(res.body.vehicle.images.map((image) => [image.id, image.position])).toEqual([
      [ids[1], 0],
      [ids[2], 1],
    ]);
    expect(await coverRows(car.id)).toEqual([{ id: ids[1], position: 0 }]);
    const files = await filesOf(car.id);
    expect(files).toHaveLength(6);
    expect(files.some((name) => name.startsWith(ids[0]))).toBe(false);
  });

  it('replaces a photo in place, keeping its position and cover', async () => {
    const { agent, car, base, ids } = await carWithThreePhotos();
    const before = await filesOf(car.id);
    const res = await agent
      .put(`${base}/images/${ids[0]}`)
      .attach('photo', await jpeg(1000, 750), 'better.jpg')
      .expect(200);
    const [first] = res.body.vehicle.images;
    expect(first).toMatchObject({ id: ids[0], position: 0, isCover: true, width: 1000 });
    expect(res.body.vehicle.images.map((image) => image.id)).toEqual(ids);
    const after = await filesOf(car.id);
    expect(after).toHaveLength(9);
    expect(after.filter((name) => !before.includes(name))).toHaveLength(3);
  });

  it('replaces a photo on a car that already has ten', async () => {
    const { agent, car, base } = await dealerWithCar();
    const res = await upload(agent, base, [[await png(), 'first.png']]).expect(201);
    const [image] = res.body.vehicle.images;
    for (let position = 1; position < 10; position += 1) {
      await insertVehicleImage(db, car.id, { position, is_cover: false });
    }
    await agent
      .put(`${base}/images/${image.id}`)
      .attach('photo', await webp(), 'new.webp')
      .expect(200);
  });

  it('leaves the photo alone when the replacement is not an image', async () => {
    const { agent, car, base, ids } = await carWithThreePhotos();
    const before = await filesOf(car.id);
    const res = await agent
      .put(`${base}/images/${ids[1]}`)
      .attach('photo', Buffer.from('nope'), { filename: 'x.jpg', contentType: 'image/jpeg' })
      .expect(422);
    expect(res.body.details).toEqual([{ path: 'photo', message: PHOTO_MESSAGES.type }]);
    expect(await filesOf(car.id)).toEqual(before);
  });

  it('keeps the last photo of a live car', async () => {
    const { agent, base } = await dealerWithCar();
    const res = await upload(agent, base, [[await png(), 'only.png']]).expect(201);
    const [image] = res.body.vehicle.images;
    await agent.post(`${base}/publish`).expect(200);
    const refused = await agent.delete(`${base}/images/${image.id}`).expect(409);
    expect(refused.body.code).toBe('LAST_PHOTO');

    await agent.patch(`${base}/status`).send({ status: 'paused' }).expect(200);
    await agent.delete(`${base}/images/${image.id}`).expect(200);
  });

  it('answers 404 for a photo of another car or a malformed id', async () => {
    const { agent, base } = await carWithThreePhotos();
    const other = await carWithThreePhotos();
    await agent.delete(`${base}/images/${other.ids[0]}`).expect(404);
    await agent.patch(`${base}/images/${other.ids[0]}/cover`).expect(404);
    await agent.delete(`${base}/images/not-a-uuid`).expect(404);
  });
});

describe('permissions', () => {
  it('refuses every photo route on another dealer’s car', async () => {
    const owner = await dealerWithCar();
    const ownerPhoto = await upload(owner.agent, owner.base, [[await png(), 'a.png']]).expect(201);
    const imageId = ownerPhoto.body.vehicle.images[0].id;
    const intruder = await dealerWithCar();

    await upload(intruder.agent, owner.base, [[await png(), 'x.png']]).expect(403);
    await intruder.agent
      .patch(`${owner.base}/images/order`)
      .send({ imageIds: [imageId] })
      .expect(403);
    await intruder.agent.patch(`${owner.base}/images/${imageId}/cover`).expect(403);
    await intruder.agent.delete(`${owner.base}/images/${imageId}`).expect(403);
    await intruder.agent
      .put(`${owner.base}/images/${imageId}`)
      .attach('photo', await png(), 'x.png')
      .expect(403);
    expect(await filesOf(owner.car.id)).toHaveLength(3);
  });

  it('refuses customers', async () => {
    const owner = await dealerWithCar();
    const { agent } = await signedInAgent(app, db, { role: 'customer' });
    await upload(agent, owner.base, [[await png(), 'x.png']]).expect(403);
  });
});
