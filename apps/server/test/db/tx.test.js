import { DOMAIN_EVENTS } from '@autolink/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { closePool, getPool, query } from '../../src/db/pool.js';
import { afterCommit, withTransaction } from '../../src/db/tx.js';
import { createEventBus } from '../../src/lib/events.js';

const { BOOKING_CONFIRMED } = DOMAIN_EVENTS;

const count = async () => (await query('SELECT count(*) AS n FROM tx_probe')).rows[0].n;
const insertProbe = (client, id) => query('INSERT INTO tx_probe (id) VALUES ($1)', [id], client);

beforeAll(async () => {
  await query('CREATE TABLE IF NOT EXISTS tx_probe (id int PRIMARY KEY)');
});
beforeEach(async () => {
  await query('TRUNCATE tx_probe');
});
afterAll(async () => {
  await query('DROP TABLE IF EXISTS tx_probe');
  await closePool();
});

describe('pool type parsing', () => {
  it('returns DATE as a YYYY-MM-DD string and int8 as a number', async () => {
    const { rows } = await query(
      `SELECT DATE '2027-01-10' AS d, count(*) AS n FROM (VALUES (1)) v`,
    );
    expect(rows[0]).toEqual({ d: '2027-01-10', n: 1 });
  });
});

describe('withTransaction', () => {
  it('commits and returns the result', async () => {
    const result = await withTransaction(async (client) => {
      await insertProbe(client, 1);
      return 'done';
    });
    expect(result).toBe('done');
    expect(await count()).toBe(1);
  });

  it('rolls back every write and rethrows when fn fails', async () => {
    const failure = new Error('stop');
    await expect(
      withTransaction(async (client) => {
        await insertProbe(client, 1);
        throw failure;
      }),
    ).rejects.toBe(failure);
    expect(await count()).toBe(0);
  });

  it('releases the client back to the pool after a failure', async () => {
    const pool = getPool();
    await withTransaction(() => Promise.reject(new Error('x'))).catch(() => {});
    expect(pool.totalCount - pool.idleCount).toBe(0);
  });

  it('runs after-commit work only after COMMIT, and skips it on rollback', async () => {
    const seen = [];
    await withTransaction(async (client) => {
      await insertProbe(client, 1);
      afterCommit(client, async () => seen.push(await count()));
    });
    expect(seen).toEqual([1]);

    await withTransaction(async (client) => {
      afterCommit(client, () => seen.push('should not run'));
      throw new Error('rollback');
    }).catch(() => {});
    expect(seen).toEqual([1]);
  });

  it('does not fail a committed transaction when after-commit work throws', async () => {
    await withTransaction(async (client) => {
      await insertProbe(client, 1);
      afterCommit(client, () => {
        throw new Error('listener broke');
      });
    });
    expect(await count()).toBe(1);
  });

  it('refuses afterCommit outside a transaction', async () => {
    const client = await getPool().connect();
    try {
      expect(() => afterCommit(client, () => {})).toThrow(/open withTransaction/);
    } finally {
      client.release();
    }
  });
});

describe('domain events', () => {
  it('runs in-transaction listeners in the same transaction', async () => {
    const bus = createEventBus();
    bus.onInTx(BOOKING_CONFIRMED, (payload, client) => insertProbe(client, payload.id));
    await withTransaction((client) => bus.emit(BOOKING_CONFIRMED, { id: 7 }, client));
    expect(await count()).toBe(1);
  });

  it('rolls back the whole transaction when an in-transaction listener throws', async () => {
    const bus = createEventBus();
    bus.onInTx(BOOKING_CONFIRMED, () => {
      throw new Error('notification failed');
    });
    await expect(
      withTransaction(async (client) => {
        await insertProbe(client, 1);
        await bus.emit(BOOKING_CONFIRMED, {}, client);
      }),
    ).rejects.toThrow('notification failed');
    expect(await count()).toBe(0);
  });

  it('runs after-commit listeners once committed, never after a rollback', async () => {
    const bus = createEventBus();
    const received = [];
    bus.onAfterCommit(BOOKING_CONFIRMED, (payload) => received.push(payload.id));

    await withTransaction((client) => bus.emit(BOOKING_CONFIRMED, { id: 1 }, client));
    await withTransaction(async (client) => {
      await bus.emit(BOOKING_CONFIRMED, { id: 2 }, client);
      throw new Error('rollback');
    }).catch(() => {});

    expect(received).toEqual([1]);
  });

  it('rejects event names not in DOMAIN_EVENTS', () => {
    const bus = createEventBus();
    expect(() => bus.onInTx('booking.typo', () => {})).toThrow(/Unknown domain event/);
  });
});
