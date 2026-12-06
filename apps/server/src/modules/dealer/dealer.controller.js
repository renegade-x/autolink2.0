import { earningsCsv } from './dealer.csv.js';
import * as service from './dealer.service.js';

/** GET /api/dealer/overview @type {import('express').RequestHandler} */
export async function overview(req, res) {
  res.json(await service.getOverview(req.user.id));
}

/** GET /api/dealer/calendar @type {import('express').RequestHandler} */
export async function calendar(req, res) {
  res.json(await service.getCalendar(req.user.id, req.query));
}

/** GET /api/dealer/earnings @type {import('express').RequestHandler} */
export async function earnings(req, res) {
  res.json(await service.getEarnings(req.user.id, req.query));
}

/** GET /api/dealer/earnings.csv @type {import('express').RequestHandler} */
export async function earningsDownload(req, res) {
  const { from, to } = req.query;
  const lines = await service.getEarningLines(req.user.id, { from, to });
  res
    .type('text/csv; charset=utf-8')
    .attachment(`autolink-earnings-${from}-to-${to}.csv`)
    .send(earningsCsv(lines));
}
