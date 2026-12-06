/**
 * Serves (dev) and emits (build) heic2any's browser bundle at /heic/heic2any.min.js
 * for the sandboxed converter frame in public/heic/. The frame loads it as a classic
 * script, so it stays out of the app's module graph.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const URL_PATH = '/heic/heic2any.min.js';

const require = createRequire(import.meta.url);
const readBundle = () => readFileSync(require.resolve('heic2any/dist/heic2any.min.js'));

/** @returns {import('vite').Plugin} */
export function heicFrame() {
  return {
    name: 'autolink-heic-frame',
    configureServer(server) {
      server.middlewares.use(URL_PATH, (_req, res) => {
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        res.end(readBundle());
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: URL_PATH.slice(1), source: readBundle() });
    },
  };
}
