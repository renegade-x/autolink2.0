import { checkReadiness, getHealth } from './health.service.js';

/** @type {import('express').RequestHandler} */
export function health(_req, res) {
  res.set('Cache-Control', 'no-store').json(getHealth());
}

/** @type {import('express').RequestHandler} */
export async function ready(_req, res) {
  res.set('Cache-Control', 'no-store').json(await checkReadiness());
}
