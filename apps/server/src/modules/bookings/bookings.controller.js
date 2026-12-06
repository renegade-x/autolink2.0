import * as service from './bookings.service.js';

/** POST /api/bookings: 201 for a new booking, 200 when the key was already used. @type {import('express').RequestHandler} */
export async function create(req, res) {
  const { booking, created } = await service.createBooking(
    req.user.id,
    req.idempotencyKey,
    req.body,
  );
  res.status(created ? 201 : 200).json({ booking });
}

/** GET /api/bookings/:id @type {import('express').RequestHandler} */
export async function getOne(req, res) {
  res.json({ booking: await service.getBooking(req.user, req.params.id) });
}

/** GET /api/bookings/:id/receipt @type {import('express').RequestHandler} */
export async function getReceipt(req, res) {
  res.json({ receipt: await service.getReceipt(req.user, req.params.id) });
}
