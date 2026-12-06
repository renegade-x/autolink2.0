import * as service from './favourites.service.js';

/** GET /api/favourites @type {import('express').RequestHandler} */
export async function list(req, res) {
  res.json(await service.listFavourites(req.user.id));
}

/** PUT /api/favourites/:vehicleId @type {import('express').RequestHandler} */
export async function save(req, res) {
  await service.saveFavourite(req.user.id, req.params.vehicleId);
  res.status(204).end();
}

/** DELETE /api/favourites/:vehicleId @type {import('express').RequestHandler} */
export async function remove(req, res) {
  await service.removeFavourite(req.user.id, req.params.vehicleId);
  res.status(204).end();
}
