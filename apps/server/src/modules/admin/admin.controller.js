import * as service from './admin.service.js';

/** GET /api/admin/users @type {import('express').RequestHandler} */
export async function listUsers(req, res) {
  res.json(await service.listUsers(req.query));
}

/** PATCH /api/admin/users/:id/status @type {import('express').RequestHandler} */
export async function changeUserStatus(req, res) {
  res.json(await service.changeUserStatus(req.params.id, req.body.status));
}

/** GET /api/admin/vehicles @type {import('express').RequestHandler} */
export async function listVehicles(req, res) {
  res.json(await service.listVehicles(req.query));
}

/** PATCH /api/admin/vehicles/:id/remove @type {import('express').RequestHandler} */
export async function removeVehicle(req, res) {
  res.json(await service.removeVehicle(req.params.id));
}
