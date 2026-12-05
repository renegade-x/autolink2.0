import { createApp } from './app.js';
import { logger } from './lib/logger.js';

const DEFAULT_PORT = 4000;
const port = Number(process.env.PORT ?? DEFAULT_PORT);

const server = createApp().listen(port, (error) => {
  if (error) {
    logger.fatal({ err: error }, 'API failed to start');
    process.exit(1);
  }
  logger.info(`API listening on http://localhost:${port}`);
});

export { server };
