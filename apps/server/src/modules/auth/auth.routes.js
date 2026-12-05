import { loginSchema, signupSchema } from '@autolink/shared';
import { Router } from 'express';

import { loginLimiter, signupLimiter } from '../../middleware/rateLimits.js';
import { validate } from '../../middleware/validate.js';
import { login, logout, me, signup } from './auth.controller.js';

export const authRouter = Router();

authRouter.post('/auth/signup', signupLimiter, validate({ body: signupSchema }), signup);
authRouter.post('/auth/login', loginLimiter, validate({ body: loginSchema }), login);
authRouter.post('/auth/logout', logout);
authRouter.get('/auth/me', me);
