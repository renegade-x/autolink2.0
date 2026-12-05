import { clearSessionCookie, setSessionCookie } from '../../lib/session.js';
import * as authService from './auth.service.js';

const NO_CONTENT = 204;

/** Strips the internal token version before the user leaves the server. */
const publicUser = ({ tokenVersion: _tv, ...user }) => user;

/** POST /api/auth/signup: creates the account and signs it in for this browser session. */
export async function signup(req, res) {
  const user = await authService.signup(req.body);
  setSessionCookie(res, user, { remember: false });
  res.status(201).json({ user: publicUser(user) });
}

/** POST /api/auth/login */
export async function login(req, res) {
  const user = await authService.login(req.body);
  setSessionCookie(res, user, { remember: req.body.remember });
  res.json({ user: publicUser(user) });
}

/** POST /api/auth/logout: always succeeds, signed in or not. */
export function logout(_req, res) {
  clearSessionCookie(res);
  res.status(NO_CONTENT).end();
}

/** GET /api/auth/me: 200 with the user, or 200 { user: null } for guests. */
export async function me(req, res) {
  res.set('Cache-Control', 'no-store').json({ user: await authService.getCurrentUser(req.user) });
}
