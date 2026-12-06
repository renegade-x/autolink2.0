/** Notifications module: in-transaction listeners for domain events, and the inbox API. */
import { events } from '../../lib/events.js';
import { registerNotificationListeners } from './notifications.listeners.js';

export { notificationsRouter } from './notifications.routes.js';

const registeredBuses = new WeakSet();

/**
 * Wires the listeners onto a bus once (the app's shared bus unless a test passes
 * its own), however many times the app is created.
 * @param {ReturnType<typeof import('../../lib/events.js').createEventBus>} [bus]
 */
export function registerNotifications(bus = events) {
  if (registeredBuses.has(bus)) return;
  registeredBuses.add(bus);
  registerNotificationListeners(bus);
}
