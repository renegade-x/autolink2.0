/** Notifications for the signed-in user: inbox, unread count, read marks. */
import { notFound } from '../../lib/AppError.js';
import * as repo from './notifications.repository.js';

/**
 * GET /notifications
 * @param {string} userId
 * @param {{ page: number, pageSize: number }} paging
 */
export async function listNotifications(userId, { page, pageSize }) {
  const { items, total, unread } = await repo.listNotifications(userId, { page, pageSize });
  return { items, page, pageSize, total, unread };
}

/** GET /notifications/unread-count @param {string} userId */
export const unreadCount = (userId) => repo.countUnread(userId);

/**
 * POST /notifications/:id/read. Someone else's notification is a 404, so ids
 * reveal nothing.
 * @param {string} userId
 * @param {string} id
 */
export async function markRead(userId, id) {
  const notification = await repo.markRead(id, userId);
  if (!notification) throw notFound('This notification was not found.');
  return notification;
}

/** POST /notifications/read-all @param {string} userId */
export const markAllRead = (userId) => repo.markAllRead(userId);
