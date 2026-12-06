import * as blocks from './vehicleBlocks.service.js';
import * as images from './vehicleImages.service.js';
import * as catalogue from './vehicles.catalogue.service.js';
import * as service from './vehicles.service.js';

/** GET /api/features @type {import('express').RequestHandler} */
export async function listFeatures(_req, res) {
  res.json({ items: await service.listFeatures() });
}

/** GET /api/dealer/vehicles @type {import('express').RequestHandler} */
export async function listMine(req, res) {
  res.json(await service.listMyFleet(req.user.id, req.query));
}

/** POST /api/dealer/vehicles @type {import('express').RequestHandler} */
export async function createDraft(req, res) {
  res.status(201).json({ vehicle: await service.createDraft(req.user.id, req.body) });
}

/** GET /api/dealer/vehicles/:id @type {import('express').RequestHandler} */
export async function getMine(req, res) {
  res.json({ vehicle: await service.getDealerVehicle(req.user.id, req.params.id) });
}

/** PATCH /api/dealer/vehicles/:id @type {import('express').RequestHandler} */
export async function update(req, res) {
  res.json({ vehicle: await service.updateDealerVehicle(req.user.id, req.params.id, req.body) });
}

/** PUT /api/dealer/vehicles/:id/features @type {import('express').RequestHandler} */
export async function setFeatures(req, res) {
  res.json({
    vehicle: await service.setVehicleFeatures(req.user.id, req.params.id, req.body.featureIds),
  });
}

/** PUT /api/dealer/vehicles/:id/rules @type {import('express').RequestHandler} */
export async function setRules(req, res) {
  res.json({ vehicle: await service.setVehicleRules(req.user.id, req.params.id, req.body.rules) });
}

/** POST /api/dealer/vehicles/:id/publish @type {import('express').RequestHandler} */
export async function publish(req, res) {
  res.json({ vehicle: await service.publishVehicle(req.user.id, req.params.id) });
}

/** PATCH /api/dealer/vehicles/:id/status @type {import('express').RequestHandler} */
export async function changeStatus(req, res) {
  res.json({
    vehicle: await service.changeVehicleStatus(req.user.id, req.params.id, req.body.status),
  });
}

/** POST /api/dealer/vehicles/:id/duplicate @type {import('express').RequestHandler} */
export async function duplicate(req, res) {
  res.status(201).json({ vehicle: await service.duplicateVehicle(req.user.id, req.params.id) });
}

/** POST /api/dealer/vehicles/:id/images (multipart "photos") @type {import('express').RequestHandler} */
export async function addImages(req, res) {
  res.status(201).json(await images.addVehicleImages(req.user.id, req.params.id, req.files ?? []));
}

/** PATCH /api/dealer/vehicles/:id/images/order @type {import('express').RequestHandler} */
export async function reorderImages(req, res) {
  res.json({
    vehicle: await images.reorderVehicleImages(req.user.id, req.params.id, req.body.imageIds),
  });
}

/** PATCH /api/dealer/vehicles/:id/images/:imageId/cover @type {import('express').RequestHandler} */
export async function setCover(req, res) {
  res.json({
    vehicle: await images.setVehicleCover(req.user.id, req.params.id, req.params.imageId),
  });
}

/** DELETE /api/dealer/vehicles/:id/images/:imageId @type {import('express').RequestHandler} */
export async function deleteImage(req, res) {
  res.json({
    vehicle: await images.deleteVehicleImage(req.user.id, req.params.id, req.params.imageId),
  });
}

/** PUT /api/dealer/vehicles/:id/images/:imageId (multipart "photo") @type {import('express').RequestHandler} */
export async function replaceImage(req, res) {
  res.json({
    vehicle: await images.replaceVehicleImage(
      req.user.id,
      req.params.id,
      req.params.imageId,
      req.file,
    ),
  });
}

/** GET /api/dealer/vehicles/:id/blocks @type {import('express').RequestHandler} */
export async function listBlocks(req, res) {
  res.json({ items: await blocks.listVehicleBlocks(req.user.id, req.params.id) });
}

/** POST /api/dealer/vehicles/:id/blocks @type {import('express').RequestHandler} */
export async function createBlock(req, res) {
  res
    .status(201)
    .json({ block: await blocks.createVehicleBlock(req.user.id, req.params.id, req.body) });
}

/** DELETE /api/dealer/vehicles/:id/blocks/:blockId @type {import('express').RequestHandler} */
export async function deleteBlock(req, res) {
  await blocks.deleteVehicleBlock(req.user.id, req.params.id, req.params.blockId);
  res.status(204).end();
}

/** GET /api/vehicles @type {import('express').RequestHandler} */
export async function search(req, res) {
  res.json(await catalogue.searchVehicles(req.query));
}

/** GET /api/vehicles/:id @type {import('express').RequestHandler} */
export async function getPublic(req, res) {
  res.json({ vehicle: await catalogue.getVehicleDetail(req.params.id) });
}

/** GET /api/vehicles/:id/availability @type {import('express').RequestHandler} */
export async function availability(req, res) {
  res.json(await catalogue.getVehicleAvailability(req.params.id, req.query));
}

/** GET /api/vehicles/:id/similar @type {import('express').RequestHandler} */
export async function similar(req, res) {
  res.json(await catalogue.getSimilarVehicles(req.params.id));
}

/** GET /api/dealerships/:id/vehicles @type {import('express').RequestHandler} */
export async function dealershipFleet(req, res) {
  res.json(await catalogue.listDealershipVehicles(req.params.id));
}

/** GET /api/vehicles/compare?ids=a,b,c @type {import('express').RequestHandler} */
export async function compare(req, res) {
  res.json(await catalogue.compareVehicles(req.query.ids));
}

/** POST /api/quotes @type {import('express').RequestHandler} */
export async function quoteTrip(req, res) {
  res.json(await catalogue.quoteTrip(req.body));
}
