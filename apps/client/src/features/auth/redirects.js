/**
 * Where people land after signing in (PRD 5.1): dealers on the dashboard,
 * admins on the admin panel, customers back where they came from (or home).
 */
import { ROLES } from '@autolink/shared';

export const ROLE_HOME = Object.freeze({
  [ROLES.DEALER]: '/dealer',
  [ROLES.ADMIN]: '/admin',
  [ROLES.CUSTOMER]: '/',
});

const AUTH_PAGES = ['/login', '/signup'];

/** @param {string} role */
export const homeForRole = (role) => ROLE_HOME[role] ?? '/';

/**
 * Accepts only same-site paths, so ?next= cannot send people to another site
 * ("//evil.test" and "https://…" are refused).
 * @param {string | null | undefined} next
 * @returns {string | null}
 */
export function safeNextPath(next) {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//')) return null;
  if (next.includes('\\')) return null;
  const pathname = next.split(/[?#]/)[0];
  return AUTH_PAGES.includes(pathname) ? null : next;
}

/**
 * @param {{ role: string }} user
 * @param {string | null | undefined} next requested page, from ?next=
 */
export function pathAfterLogin(user, next) {
  const safe = safeNextPath(next);
  if (user.role === ROLES.CUSTOMER) return safe ?? '/';
  const home = homeForRole(user.role);
  // Staff go to their area, unless they were heading to a page inside it.
  return safe && (safe === home || safe.startsWith(`${home}/`)) ? safe : home;
}

/** /login?next=<current page> for a protected page. @param {{ pathname: string, search?: string }} location */
export function loginPathFor(location) {
  const next = `${location.pathname}${location.search ?? ''}`;
  return `/login?next=${encodeURIComponent(next)}`;
}
