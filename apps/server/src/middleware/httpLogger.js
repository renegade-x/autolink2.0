import { pinoHttp } from 'pino-http';

import { logger } from '../lib/logger.js';

const SERVER_ERROR = 500;

/**
 * One log line per request with the request id (`req.log` for handlers).
 * 5xx at error level; 4xx are normal client mistakes and stay at info.
 */
export const httpLogger = pinoHttp({
  logger,
  genReqId: (req) => req.id,
  customLogLevel: (_req, res, error) =>
    error || res.statusCode >= SERVER_ERROR ? 'error' : 'info',
  // Keep lines short: method, url and status are enough; headers only on errors are noise.
  serializers: {
    req: (req) => ({ id: req.id, method: req.method, url: req.url }),
    res: (res) => ({ statusCode: res.statusCode }),
  },
  autoLogging: { ignore: (req) => req.url === '/api/health' },
});
