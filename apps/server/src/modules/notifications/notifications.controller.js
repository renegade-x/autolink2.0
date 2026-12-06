import * as service from './notifications.service.js';

/** GET /api/notifications @type {import('express').RequestHandler} */
export async function list(req, res) {
  res.json(await service.listNotifications(req.user.id, req.query));
}

/** GET /api/notifications/unread-count @type {import('express').RequestHandler} */
export async function unreadCount(req, res) {
  res.json({ count: await service.unreadCount(req.user.id) });
}

/** POST /api/notifications/:id/read @type {import('express').RequestHandler} */
export async function markRead(req, res) {
  res.json({ notification: await service.markRead(req.user.id, req.params.id) });
}

/** POST /api/notifications/read-all @type {import('express').RequestHandler} */
export async function markAllRead(req, res) {
  res.json({ updated: await service.markAllRead(req.user.id) });
}
