/**
 * Server clock. All "today" logic goes through here so it uses Asia/Karachi and
 * tests can control time with fake timers.
 */
import { todayInKarachi } from '@autolink/shared';

/** The current instant. */
export const now = () => new Date();

/** Today's business date in Asia/Karachi, 'YYYY-MM-DD'. */
export const today = () => todayInKarachi(now());
