/**
 * Session tokens and the session cookie (ARCHITECTURE 6.4, PRD 5.1).
 * The JWT carries { sub, role, tv, rmb }: tv (token version) lets the server end
 * every session of a user at once; rmb keeps "remember me" when re-issued.
 */
import jwt from 'jsonwebtoken';

import { getEnv } from '../config/env.js';

export const SESSION_COOKIE = 'al_session';
const ALGORITHM = 'HS256';
const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * Without "remember me" the cookie ends when the browser closes; the token itself
 * also expires after a day in case the browser restores the session.
 */
const BROWSER_SESSION_TTL = '1d';

/**
 * @typedef {{ id: string, role: string, tokenVersion: number }} SessionSubject
 * @typedef {{ userId: string, role: string, tokenVersion: number, remember: boolean }} SessionClaims
 */

/**
 * @param {SessionSubject} subject
 * @param {{ remember: boolean }} options
 */
export function signSession({ id, role, tokenVersion }, { remember }) {
  const env = getEnv();
  return jwt.sign({ sub: id, role, tv: tokenVersion, rmb: remember }, env.JWT_SECRET, {
    algorithm: ALGORITHM,
    expiresIn: remember ? `${env.JWT_TTL_DAYS}d` : BROWSER_SESSION_TTL,
  });
}

/**
 * @param {string | undefined} token
 * @returns {SessionClaims | null} null for a missing, expired, tampered or malformed token
 */
export function verifySession(token) {
  if (!token) return null;
  try {
    const claims = jwt.verify(token, getEnv().JWT_SECRET, { algorithms: [ALGORITHM] });
    if (typeof claims.sub !== 'string' || !Number.isInteger(claims.tv)) return null;
    return {
      userId: claims.sub,
      role: claims.role,
      tokenVersion: claims.tv,
      remember: claims.rmb === true,
    };
  } catch {
    // Invalid tokens are normal (expired, old secret): the visitor is simply signed out.
    return null;
  }
}

function cookieOptions() {
  return { httpOnly: true, sameSite: 'lax', secure: getEnv().isProduction, path: '/' };
}

/**
 * Signs a token and sets the cookie. With "remember me" it lasts JWT_TTL_DAYS;
 * otherwise it is a browser-session cookie (no Max-Age).
 * @param {import('express').Response} res
 * @param {SessionSubject} subject
 * @param {{ remember: boolean }} options
 */
export function setSessionCookie(res, subject, { remember }) {
  const options = cookieOptions();
  if (remember) options.maxAge = getEnv().JWT_TTL_DAYS * DAY_MS;
  res.cookie(SESSION_COOKIE, signSession(subject, { remember }), options);
}

/** @param {import('express').Response} res */
export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, cookieOptions());
}
