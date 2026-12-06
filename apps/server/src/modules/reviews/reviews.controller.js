import * as service from './reviews.service.js';

/** POST /api/bookings/:id/review @type {import('express').RequestHandler} */
export async function create(req, res) {
  res.status(201).json(await service.createReview(req.user, req.params.id, req.body));
}

/** POST /api/reviews/:id/reply @type {import('express').RequestHandler} */
export async function reply(req, res) {
  res.json(await service.replyToReview(req.user, req.params.id, req.body));
}

/** GET /api/vehicles/:id/reviews @type {import('express').RequestHandler} */
export async function listForVehicle(req, res) {
  res.json(await service.listVehicleReviews(req.params.id, req.query));
}

/** GET /api/dealerships/:id/reviews @type {import('express').RequestHandler} */
export async function listForDealership(req, res) {
  res.json(await service.listDealershipReviews(req.params.id, req.query));
}

/** GET /api/dealer/reviews @type {import('express').RequestHandler} */
export async function listForDealer(req, res) {
  res.json(await service.listDealerReviews(req.user.id, req.query));
}
