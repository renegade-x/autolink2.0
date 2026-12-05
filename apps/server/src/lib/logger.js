import pino from 'pino';

const isDevelopment = (process.env.NODE_ENV ?? 'development') === 'development';

/**
 * Application logger. Pretty output in development only; JSON lines elsewhere
 * so logs stay machine-readable.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  transport: isDevelopment ? { target: 'pino-pretty', options: { colorize: true } } : undefined,
});
