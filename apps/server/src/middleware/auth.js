/**
 * Who is calling (ARCHITECTURE 6.4). attachUser never rejects; requireAuth and
 * requireRole do. Ownership checks live in services.
 */
import { forbidden, unauthorized } from '../lib/AppError.js';
import { clearSessionCookie, SESSION_COOKIE, verifySession } from '../lib/session.js';
import { resolveSession } from '../modules/users/index.js';

/**
 * Sets req.user = { id, role } and req.auth = { remember } for a valid session;
 * otherwise req.user = null. A stale cookie (suspended user, old token version)
 * is cleared so the browser stops sending it.
 * @type {import('express').RequestHandler}
 */
export async function attachUser(req, res, next) {
  req.user = null;
  req.auth = null;
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) return next();

  const claims = verifySession(token);
  const session = claims ? await resolveSession(claims) : null;
  if (!session) {
    clearSessionCookie(res);
    return next();
  }
  req.user = { id: session.id, role: session.role };
  req.auth = { remember: claims.remember, tokenVersion: session.tokenVersion };
  next();
}

/** 401 unless signed in. @type {import('express').RequestHandler} */
export function requireAuth(req, _res, next) {
  if (!req.user) throw unauthorized();
  next();
}

/**
 * 401 unless signed in, 403 unless the user has one of the roles.
 * @param {...('customer' | 'dealer' | 'admin')} roles
 * @returns {import('express').RequestHandler}
 */
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) throw unauthorized();
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };
}
