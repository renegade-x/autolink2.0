/** Dealerships module: profile, logo, default terms and rules, public profile. */
export { dealershipsRouter } from './dealerships.routes.js';
export {
  createDealershipForOwner,
  getDealershipForOwner,
  getDefaults,
} from './dealerships.service.js';
