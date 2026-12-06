/**
 * What the dealer's edit form gets for one car, after every write.
 */
import { getStorage } from '../../lib/storage.js';
import * as imageRepo from './vehicleImages.repository.js';
import * as repo from './vehicles.repository.js';

/**
 * A photo as the API shows it: URLs per width instead of storage keys.
 * @param {import('./vehicleImages.repository.js').VehicleImage} image
 */
export function toImageView({ keys, ...image }) {
  const storage = getStorage();
  return {
    ...image,
    urls: {
      400: storage.url(keys[400]),
      800: storage.url(keys[800]),
      1600: storage.url(keys[1600]),
    },
  };
}

/**
 * The car with its features, rules and photos.
 * @param {import('./vehicles.repository.js').Vehicle} vehicle
 */
export async function toDetail(vehicle, client) {
  // Sequential: a transaction client runs one query at a time.
  const featureIds = await repo.findVehicleFeatureIds(vehicle.id, client);
  const rules = await repo.findVehicleRules(vehicle.id, client);
  const images = (await imageRepo.listImages(vehicle.id, client)).map(toImageView);
  return {
    ...vehicle,
    featureIds,
    rules,
    images,
    photoCount: images.length,
    coverUrl: images[0]?.urls[400] ?? null,
  };
}
