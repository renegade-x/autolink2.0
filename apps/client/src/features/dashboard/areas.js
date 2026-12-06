/**
 * Empty-state copy for dashboard areas until their phases fill them in.
 * Keyed by route path segment ('' = overview).
 */
export const DEALER_AREAS = Object.freeze({
  '': {
    title: 'Overview',
    emptyTitle: 'Your dashboard',
    emptyText: 'Requests, today’s pickups and returns, and this month’s earnings will show here.',
  },
  requests: {
    title: 'Requests',
    emptyTitle: 'No requests waiting',
    emptyText: 'New booking requests appear here for you to accept or decline.',
  },
  bookings: {
    title: 'Bookings',
    emptyTitle: 'No bookings yet',
    emptyText: 'Confirmed, active and past bookings for your cars appear here.',
  },
  fleet: {
    title: 'Fleet',
    emptyTitle: 'No cars listed yet',
    emptyText: 'Add your cars here, with photos, prices and rules.',
  },
  calendar: {
    title: 'Calendar',
    emptyTitle: 'Nothing scheduled',
    emptyText: 'See every car’s bookings and blocked dates on one calendar.',
  },
  earnings: {
    title: 'Earnings',
    emptyTitle: 'No earnings yet',
    emptyText: 'Completed trips add up here, month by month.',
  },
  reviews: {
    title: 'Reviews',
    emptyTitle: 'No reviews yet',
    emptyText: 'Customer reviews of your cars appear here, ready for your reply.',
  },
  profile: {
    title: 'Dealership profile',
    emptyTitle: 'Set up your dealership',
    emptyText: 'Your business name, address, phone and hours will be edited here.',
  },
  notifications: {
    title: 'Notifications',
    emptyTitle: 'You are all caught up',
    emptyText: 'Updates about requests, trips and reviews appear here.',
  },
});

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
