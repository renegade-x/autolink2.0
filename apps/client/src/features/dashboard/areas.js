/**
 * Empty-state copy for admin areas until phase 15 fills them in.
 * Keyed by route path segment ('' = overview).
 */
export const ADMIN_AREAS = Object.freeze({
  '': {
    title: 'Overview',
    emptyTitle: 'Admin panel',
    emptyText: 'Manage user accounts and car listings from the sections in the menu.',
  },
  users: {
    title: 'Users',
    emptyTitle: 'User management',
    emptyText: 'Search users and suspend or reactivate accounts here.',
  },
  listings: {
    title: 'Listings',
    emptyTitle: 'Listing management',
    emptyText: 'Search car listings and remove ones that break the rules here.',
  },
});
