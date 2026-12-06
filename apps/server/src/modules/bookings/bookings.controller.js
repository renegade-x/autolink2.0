import * as lists from './bookings.lists.service.js';
import * as service from './bookings.service.js';
import * as status from './bookings.status.service.js';

/** POST /api/bookings: 201 for a new booking, 200 when the key was already used. @type {import('express').RequestHandler} */
export async function create(req, res) {
  const { booking, created } = await service.createBooking(
    req.user.id,
    req.idempotencyKey,
    req.body,
  );
  res.status(created ? 201 : 200).json({ booking });
}

/** GET /api/bookings?tab @type {import('express').RequestHandler} */
export async function listMine(req, res) {
  res.json(await lists.listMyBookings(req.user.id, req.query));
}

/** GET /api/bookings/:id @type {import('express').RequestHandler} */
export async function getOne(req, res) {
  res.json({ booking: await service.getBooking(req.user, req.params.id) });
}

/** POST /api/bookings/:id/status @type {import('express').RequestHandler} */
export async function changeStatus(req, res) {
  res.json({ booking: await status.changeBookingStatus(req.user, req.params.id, req.body) });
}

/** GET /api/bookings/:id/receipt @type {import('express').RequestHandler} */
export async function getReceipt(req, res) {
  res.json({ receipt: await service.getReceipt(req.user, req.params.id) });
}

/** GET /api/dealer/requests @type {import('express').RequestHandler} */
export async function listRequests(req, res) {
  res.json({ items: await lists.listDealerRequests(req.user.id) });
}

/** GET /api/dealer/bookings @type {import('express').RequestHandler} */
export async function listDealerBookings(req, res) {
  res.json(await lists.listDealerBookings(req.user.id, req.query));
}
