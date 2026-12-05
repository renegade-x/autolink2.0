/**
 * In-process domain events (ARCHITECTURE 6.5). Modules talk across boundaries
 * through these instead of importing each other's internals.
 *
 * - onInTx listeners run inside the emitting transaction; a throw rolls it back.
 * - onAfterCommit listeners run after COMMIT; errors are logged, never thrown.
 */
import { DOMAIN_EVENTS } from '@autolink/shared';

import { afterCommit } from '../db/tx.js';

const KNOWN_EVENTS = new Set(Object.values(DOMAIN_EVENTS));

function assertKnown(eventName) {
  if (!KNOWN_EVENTS.has(eventName)) {
    throw new Error(`Unknown domain event "${eventName}". Add it to DOMAIN_EVENTS first.`);
  }
}

/** Creates an isolated event bus (the app uses the default one below; tests make their own). */
export function createEventBus() {
  /** @type {Map<string, Function[]>} */
  const inTx = new Map();
  /** @type {Map<string, Function[]>} */
  const after = new Map();

  const add = (map, eventName, fn) => {
    assertKnown(eventName);
    map.set(eventName, [...(map.get(eventName) ?? []), fn]);
  };

  return {
    /**
     * @param {string} eventName one of DOMAIN_EVENTS
     * @param {(payload: any, client: import('pg').ClientBase) => unknown} fn
     */
    onInTx: (eventName, fn) => add(inTx, eventName, fn),

    /**
     * @param {string} eventName one of DOMAIN_EVENTS
     * @param {(payload: any) => unknown} fn
     */
    onAfterCommit: (eventName, fn) => add(after, eventName, fn),

    /**
     * Emits inside an open withTransaction(): awaits in-transaction listeners in
     * order, then queues after-commit listeners for this transaction.
     * @param {string} eventName
     * @param {Record<string, unknown>} payload
     * @param {import('pg').ClientBase} client the transaction's client
     */
    async emit(eventName, payload, client) {
      assertKnown(eventName);
      for (const fn of inTx.get(eventName) ?? []) {
        await fn(payload, client);
      }
      for (const fn of after.get(eventName) ?? []) {
        afterCommit(client, () => fn(payload));
      }
    },
  };
}

/** The application's event bus. */
export const events = createEventBus();
