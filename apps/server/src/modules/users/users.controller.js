import { setSessionCookie } from '../../lib/session.js';
import * as usersService from './users.service.js';

/** PATCH /api/users/me @type {import('express').RequestHandler} */
export async function updateMe(req, res) {
  res.json({ user: await usersService.updateProfile(req.user.id, req.body) });
}

/**
 * PATCH /api/users/me/password. Other sessions end (token version bumped);
 * this one gets a fresh cookie so the user stays signed in here.
 * @type {import('express').RequestHandler}
 */
export async function changeMyPassword(req, res) {
  const { user, tokenVersion } = await usersService.changePassword(req.user.id, req.body);
  setSessionCookie(
    res,
    { id: user.id, role: user.role, tokenVersion },
    { remember: req.auth.remember },
  );
  res.json({ user });
}

/** POST /api/users/me/avatar (multipart, field "avatar") @type {import('express').RequestHandler} */
export async function uploadMyAvatar(req, res) {
  res.json({ user: await usersService.changeAvatar(req.user.id, req.file) });
}
