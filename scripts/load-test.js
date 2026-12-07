/**
 * npm run loadtest [-- <scenario>...] [--url http://localhost:4000] [--duration 20]
 *
 * autocannon scenarios against a running API (PRD 7): search with dates and
 * filters, car detail, quote and booking creation. Run it on the load data set
 * (`npm run db:seed:load`) against the production build (`npm start`). Every
 * response time is recorded, so p95 is exact. Booking creation signs in load
 * customers and sends each request from its own documentation-range IP
 * (X-Forwarded-For, trusted one hop), so the per-IP booking limit does not turn
 * the test into a rate-limit test. It writes bookings: reset the data afterwards.
 */
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';

import autocannon from 'autocannon';

import { addDaysToDate, todayInKarachi } from '@autolink/shared';

import { runScript, say } from './lib/cli.js';

/** PRD 7 targets: p95 in milliseconds. */
const TARGETS = Object.freeze({ search: 200, detail: 150, quote: 150, booking: 150 });
const CITIES = ['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar'];
const CATEGORIES = ['suv', 'sedan', 'hatchback', 'luxury', 'van', 'pickup'];
const SORTS = ['recommended', 'price_asc', 'price_desc', 'newest', 'rating'];
const CUSTOMERS = 20;
const CAR_PAGES = 4;
const CUSTOMER_PASSWORD = 'Customer123'; // demo password (db/seed/data.js), dev data only
const TEST_CARD = {
  number: '4242424242424242',
  expiry: '12/30',
  cvc: '123',
  nameOnCard: 'Load Test',
};

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    url: { type: 'string', default: 'http://localhost:4000' },
    duration: { type: 'string', default: '20' },
    connections: { type: 'string', default: '10' },
  },
});

const pick = (list, i) => list[i % list.length];
let counter = 0;
const next = () => (counter += 1);
/** A fresh 198.18.0.0/15 address (reserved for benchmarks) per call. */
const nextIp = () => {
  const n = next();
  return `198.18.${Math.floor(n / 250) % 256}.${(n % 250) + 1}`;
};

/** A trip a few weeks to months ahead: 1-5 days, inside the 90-day search window. */
function trip(i, { from: earliest = 20, span = 60 } = {}) {
  const from = addDaysToDate(todayInKarachi(), earliest + (i % span));
  return { from, to: addDaysToDate(from, i % 5) };
}

async function getJson(url, init) {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${init?.method ?? 'GET'} ${url} → ${res.status}`);
  return res.json();
}

/** Live cars across cities (several result pages each), for detail, quote and booking. */
async function liveCars(base) {
  const cars = [];
  for (const city of CITIES) {
    for (let page = 1; page <= CAR_PAGES; page += 1) {
      const { items } = await getJson(`${base}/api/vehicles?city=${city}&pageSize=48&page=${page}`);
      // Chauffeur-only cars must be asked for with a driver.
      cars.push(...items.map((v) => ({ id: v.id, withDriver: v.driverOption === 'driver' })));
    }
  }
  if (cars.length === 0) throw new Error('No live cars found. Run npm run db:seed:load first.');
  return cars;
}

/** Session cookies for load customers, each signed in from its own address. */
async function customerCookies(base) {
  const cookies = [];
  for (let n = 1; n <= CUSTOMERS; n += 1) {
    const res = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': nextIp() },
      body: JSON.stringify({ email: `load.customer${n}@mail.test`, password: CUSTOMER_PASSWORD }),
    });
    if (!res.ok) throw new Error(`Login for load.customer${n} failed (${res.status}).`);
    cookies.push(res.headers.getSetCookie()[0].split(';')[0]);
  }
  return cookies;
}

/** Each scenario returns autocannon's setupRequest for one request. */
const SCENARIOS = {
  search: () => (req) => {
    const i = next();
    const { from, to } = trip(i);
    const query = new URLSearchParams({ city: pick(CITIES, i), from, to, sort: pick(SORTS, i) });
    if (i % 2 === 0) query.set('category', pick(CATEGORIES, i));
    if (i % 3 === 0) query.set('transmission', 'automatic');
    if (i % 4 === 0) query.set('priceMax', String(10000 + (i % 8) * 5000));
    if (i % 5 === 0) query.set('page', String(1 + (i % 3)));
    return { ...req, method: 'GET', path: `/api/vehicles?${query}` };
  },
  detail:
    ({ cars }) =>
    (req) => ({ ...req, method: 'GET', path: `/api/vehicles/${pick(cars, next()).id}` }),
  quote:
    ({ cars }) =>
    (req) => {
      const i = next();
      const car = pick(cars, i * 7);
      return {
        ...req,
        method: 'POST',
        path: '/api/quotes',
        headers: { ...req.headers, 'content-type': 'application/json' },
        body: JSON.stringify({ vehicleId: car.id, withDriver: car.withDriver, ...trip(i) }),
      };
    },
  booking:
    ({ cars, cookies }) =>
    (req) => {
      const i = next();
      const car = pick(cars, i * 13);
      return {
        ...req,
        method: 'POST',
        path: '/api/bookings',
        headers: {
          'content-type': 'application/json',
          cookie: pick(cookies, i),
          'idempotency-key': randomUUID(),
          'x-forwarded-for': nextIp(),
        },
        body: JSON.stringify({
          vehicleId: car.id,
          withDriver: car.withDriver,
          ...trip(i, { from: 160, span: 200 }),
          paymentMethod: i % 2 === 0 ? 'card' : 'cash',
          ...(i % 2 === 0 && { card: TEST_CARD }),
        }),
      };
    },
};

const percentile = (sorted, p) =>
  sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)];

/** Runs one scenario and returns its summary row. */
function runScenario(name, setupRequest, { url, duration, connections }) {
  const times = [];
  const statuses = {};
  return new Promise((resolve, reject) => {
    const instance = autocannon(
      { url, duration, connections, requests: [{ setupRequest }] },
      (error, result) => {
        if (error) return reject(error);
        times.sort((a, b) => a - b);
        const p95 = percentile(times, 0.95);
        resolve({
          scenario: name,
          requests: times.length,
          rps: Math.round(result.requests.average),
          p50: percentile(times, 0.5).toFixed(1),
          p95: p95.toFixed(1),
          p99: percentile(times, 0.99).toFixed(1),
          target: `< ${TARGETS[name]}`,
          pass: p95 < TARGETS[name] ? 'yes' : 'NO',
          statuses: Object.entries(statuses)
            .map(([code, n]) => `${code}×${n}`)
            .join(' '),
        });
      },
    );
    instance.on('response', (_client, statusCode, _bytes, responseTime) => {
      times.push(responseTime);
      statuses[statusCode] = (statuses[statusCode] ?? 0) + 1;
    });
  });
}

await runScript(async () => {
  const names = positionals.length > 0 ? positionals : Object.keys(SCENARIOS);
  const unknown = names.filter((n) => !SCENARIOS[n]);
  if (unknown.length > 0) throw new Error(`Unknown scenario: ${unknown.join(', ')}`);
  const options = {
    url: values.url,
    duration: Number(values.duration),
    connections: Number(values.connections),
  };

  const context = { cars: await liveCars(options.url) };
  if (names.includes('booking')) context.cookies = await customerCookies(options.url);
  say(
    `${context.cars.length} live cars; ${options.connections} connections, ${options.duration} s each.`,
  );

  const rows = [];
  for (const name of names) {
    say(`Running ${name}...`);
    // Warm-up so connection set-up and first-query planning are not measured.
    await runScenario(name, SCENARIOS[name](context), { ...options, duration: 3 });
    rows.push(await runScenario(name, SCENARIOS[name](context), options));
  }
  console.table(rows); // eslint-disable-line no-console -- a CLI report, not app logging
  if (rows.some((r) => r.pass !== 'yes')) process.exitCode = 1;
});
