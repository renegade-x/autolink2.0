/** Health module: liveness and readiness probes (ARCHITECTURE 8.1). */
export { healthRouter } from './health.routes.js';
export { checkReadiness, getHealth } from './health.service.js';
