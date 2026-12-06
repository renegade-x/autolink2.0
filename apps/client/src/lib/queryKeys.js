/** Every TanStack Query key in one place, so invalidation never misses one. */
export const queryKeys = Object.freeze({
  me: ['auth', 'me'],
  /** true after the user logged out in this tab (not after a session expired) */
  signedOut: ['auth', 'signedOut'],
  features: ['features'],
  dealership: ['dealer', 'dealership'],
  /** Every fleet page; pass params for one page. */
  fleet: (params) => (params ? ['dealer', 'fleet', params] : ['dealer', 'fleet']),
  vehicle: (id) => ['dealer', 'vehicle', id],
});
