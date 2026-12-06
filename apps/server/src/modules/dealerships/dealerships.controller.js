import * as service from './dealerships.service.js';

/** GET /api/dealer/dealership @type {import('express').RequestHandler} */
export async function getMine(req, res) {
  res.json({ dealership: await service.getMyDealership(req.user.id) });
}

/** PUT /api/dealer/dealership @type {import('express').RequestHandler} */
export async function updateMine(req, res) {
  res.json({ dealership: await service.updateMyDealership(req.user.id, req.body) });
}

/** POST /api/dealer/dealership/logo (multipart, field "logo") @type {import('express').RequestHandler} */
export async function uploadMyLogo(req, res) {
  res.json({ dealership: await service.changeMyLogo(req.user.id, req.file) });
}

/** PUT /api/dealer/dealership/defaults @type {import('express').RequestHandler} */
export async function updateMyDefaults(req, res) {
  res.json({ defaults: await service.updateMyDefaults(req.user.id, req.body) });
}

/** GET /api/dealerships/:id @type {import('express').RequestHandler} */
export async function getPublic(req, res) {
  res.json({ dealership: await service.getPublicDealership(req.params.id) });
}
