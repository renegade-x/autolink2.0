import pino from 'pino';

// Read straight from process.env: the logger must work even when env
// validation fails, so it can report that failure.
const nodeEnv = process.env.NODE_ENV ?? 'development';

/** Never log credentials, session cookies or card data (CLAUDE.md 8). */
const REDACT_PATHS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'res.headers["set-cookie"]',
  '*.password',
  '*.passwordHash',
  '*.password_hash',
  '*.card',
  '*.cardNumber',
  '*.token',
];

/**
 * Application logger. Pretty output in development only; JSON lines elsewhere
 * so logs stay machine-readable.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL || (nodeEnv === 'test' ? 'silent' : 'info'),
  redact: { paths: REDACT_PATHS, censor: '[redacted]' },
  transport:
    nodeEnv === 'development'
      ? { target: 'pino-pretty', options: { colorize: true, ignore: 'pid,hostname' } }
      : undefined,
});
