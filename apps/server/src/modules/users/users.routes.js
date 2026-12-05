import { passwordChangeSchema, profileUpdateSchema } from '@autolink/shared';
import { Router } from 'express';

import { requireAuth } from '../../middleware/auth.js';
import { singleImage } from '../../middleware/upload.js';
import { validate } from '../../middleware/validate.js';
import { changeMyPassword, updateMe, uploadMyAvatar } from './users.controller.js';

export const usersRouter = Router();

usersRouter.patch('/users/me', requireAuth, validate({ body: profileUpdateSchema }), updateMe);
usersRouter.patch(
  '/users/me/password',
  requireAuth,
  validate({ body: passwordChangeSchema }),
  changeMyPassword,
);
usersRouter.post('/users/me/avatar', requireAuth, singleImage('avatar'), uploadMyAvatar);
