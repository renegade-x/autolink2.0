/**
 * npm run lighthouse [-- --url http://localhost:4000]
 *
 * Lighthouse (mobile profile: Moto G-class phone, slow 4G, 4x CPU slowdown) on
 * Home, Results and a car page of the production build (`npm run build && npm start`),
 * checked against PRD 7: LCP < 2.5 s, accessibility >= 95, first-load JS < 200 KB gzip.
 * Needs Chrome installed. Reports land in ./lighthouse (git-ignored).
 */
import { execFile } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify, parseArgs } from 'node:util';

import { addDaysToDate, todayInKarachi } from '@autolink/shared';

import { runScript, say } from './lib/cli.js';

const run = promisify(execFile);
const LIGHTHOUSE_CLI = path.resolve('node_modules/lighthouse/cli/index.js');
const OUT_DIR = path.resolve('lighthouse');
const TARGETS = Object.freeze({ lcpMs: 2500, accessibility: 95, scriptKb: 200 });

const { values } = parseArgs({
  options: { url: { type: 'string', default: 'http://localhost:4000' } },
});

/** Home, a dated Lahore search and the first car it lists. */
async function pages(base) {
  const from = addDaysToDate(todayInKarachi(), 14);
  const search = `/cars?city=Lahore&from=${from}&to=${addDaysToDate(from, 3)}`;
  const res = await fetch(`${base}/api/vehicles?city=Lahore&pageSize=1`);
  if (!res.ok) throw new Error(`The API at ${base} answered ${res.status}. Is npm start running?`);
  const { items } = await res.json();
  if (items.length === 0) throw new Error('No live cars in Lahore. Seed the database first.');
  return { home: '/', results: search, car: `/cars/${items[0].id}` };
}

async function audit(name, url) {
  const outputPath = path.join(OUT_DIR, `${name}.json`);
  await run(process.execPath, [
    LIGHTHOUSE_CLI,
    url,
    '--quiet',
    '--only-categories=performance,accessibility',
    '--chrome-flags=--headless=new',
    '--output=json',
    `--output-path=${outputPath}`,
  ]);
  const report = JSON.parse(await readFile(outputPath, 'utf8'));
  const scripts = report.audits['resource-summary'].details.items.find(
    (item) => item.resourceType === 'script',
  );
  const lcpMs = report.audits['largest-contentful-paint'].numericValue;
  const accessibility = Math.round(report.categories.accessibility.score * 100);
  const scriptKb = Math.round(scripts.transferSize / 1024);
  return {
    page: name,
    performance: Math.round(report.categories.performance.score * 100),
    'LCP (s)': (lcpMs / 1000).toFixed(2),
    accessibility,
    'JS (KB gzip)': scriptKb,
    pass:
      lcpMs < TARGETS.lcpMs && accessibility >= TARGETS.accessibility && scriptKb < TARGETS.scriptKb
        ? 'yes'
        : 'NO',
  };
}

await runScript(async () => {
  await mkdir(OUT_DIR, { recursive: true });
  const rows = [];
  for (const [name, route] of Object.entries(await pages(values.url))) {
    say(`Auditing ${name} (${route})...`);
    rows.push(await audit(name, `${values.url}${route}`));
  }
  console.table(rows); // eslint-disable-line no-console -- a CLI report, not app logging
  say(`Full reports: ${OUT_DIR}`);
  if (rows.some((r) => r.pass !== 'yes')) process.exitCode = 1;
});
