import { paginationQuerySchema, uuidParams } from '@autolink/shared';
import { Router } from 'express';

import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { list, markAllRead, markRead, unreadCount } from './notifications.controller.js';

export const notificationsRouter = Router();

notificationsRouter.get(
  '/notifications',
  requireAuth,
  validate({ query: paginationQuerySchema }),
  list,
);
notificationsRouter.get('/notifications/unread-count', requireAuth, unreadCount);
notificationsRouter.post('/notifications/read-all', requireAuth, markAllRead);
notificationsRouter.post(
  '/notifications/:id/read',
  requireAuth,
  validate({ params: uuidParams('id') }),
  markRead,
);
