/**
 * Route table (ARCHITECTURE 10). Every page is code-split with the route `lazy`
 * loader; shells and guards load with the app. Later phases add their routes here.
 */
import { ROLES } from '@autolink/shared';
import { createBrowserRouter, Outlet, ScrollRestoration } from 'react-router';

import { AdminShell } from './components/layout/AdminShell.jsx';
import { AppShell } from './components/layout/AppShell.jsx';
import { DealerShell } from './components/layout/DealerShell.jsx';
import { PageSkeleton } from './components/layout/PageSkeleton.jsx';
import { RouteFocus } from './components/layout/RouteFocus.jsx';
import { GuestOnly, RequireRole } from './features/auth/guards.jsx';
import { vehicleQuery } from './features/car/vehicleQuery.js';
import { RequireCompleteDealership } from './features/dealership/RequireCompleteDealership.jsx';
import { ErrorPage } from './pages/ErrorPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';

function Root() {
  return (
    <>
      <ScrollRestoration />
      <RouteFocus />
      <Outlet />
    </>
  );
}

/** Loads a named export as the route's component. */
const page = (load, name) => async () => ({ Component: (await load())[name] });

const devRoutes = import.meta.env.DEV
  ? [
      {
        path: 'dev/components',
        lazy: page(() => import('./pages/DevComponentsPage.jsx'), 'DevComponentsPage'),
      },
    ]
  : [];

/**
 * Starts the car request while the page's code downloads (they ran one after the
 * other before; car-page LCP, PRD 7). Not awaited: the page shows its own skeleton.
 * @param {import('@tanstack/react-query').QueryClient} queryClient
 */
const carLoader =
  (queryClient) =>
  ({ params }) => {
    queryClient.prefetchQuery(vehicleQuery(params.id));
    return null;
  };

/**
 * The route table. With a query client, loaders start page data early.
 * @param {import('@tanstack/react-query').QueryClient} [queryClient]
 */
export const createRoutes = (queryClient) => [
  {
    element: <Root />,
    errorElement: <ErrorPage />,
    hydrateFallbackElement: <PageSkeleton />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, lazy: page(() => import('./features/home/HomePage.jsx'), 'HomePage') },
          {
            path: 'cars',
            lazy: page(() => import('./features/search/ResultsPage.jsx'), 'ResultsPage'),
          },
          {
            path: 'cars/:id',
            loader: queryClient && carLoader(queryClient),
            lazy: page(() => import('./features/car/CarPage.jsx'), 'CarPage'),
          },
          {
            path: 'dealers/:id',
            lazy: page(() => import('./features/dealers/DealerPage.jsx'), 'DealerPage'),
          },
          {
            path: 'compare',
            lazy: page(() => import('./features/compare/ComparePage.jsx'), 'ComparePage'),
          },
          {
            // Checkout, bookings, receipts, notifications and saved cars: customers only; guests sign in and come back.
            element: <RequireRole roles={[ROLES.CUSTOMER]} />,
            children: [
              {
                path: 'book/:vehicleId',
                lazy: page(() => import('./features/checkout/CheckoutPage.jsx'), 'CheckoutPage'),
              },
              {
                path: 'bookings/:id/confirmation',
                lazy: page(
                  () => import('./features/checkout/ConfirmationPage.jsx'),
                  'ConfirmationPage',
                ),
              },
              {
                path: 'bookings',
                lazy: page(
                  () => import('./features/bookings/MyBookingsPage.jsx'),
                  'MyBookingsPage',
                ),
              },
              {
                path: 'bookings/:id',
                lazy: page(() => import('./features/bookings/BookingPages.jsx'), 'BookingPage'),
              },
              {
                path: 'notifications',
                lazy: page(
                  () => import('./features/notifications/NotificationsPage.jsx'),
                  'NotificationsPage',
                ),
              },
              {
                path: 'saved',
                lazy: page(() => import('./features/favourites/SavedPage.jsx'), 'SavedPage'),
              },
              {
                path: 'bookings/:id/receipt',
                lazy: page(() => import('./features/checkout/ReceiptPage.jsx'), 'ReceiptPage'),
              },
            ],
          },
          {
            element: <GuestOnly />,
            children: [
              {
                path: 'login',
                lazy: page(() => import('./features/auth/LoginPage.jsx'), 'LoginPage'),
              },
              {
                path: 'signup',
                lazy: page(() => import('./features/auth/SignupPage.jsx'), 'SignupPage'),
              },
            ],
          },
          ...devRoutes,
          // Static: ErrorPage also renders it, so it is in the main bundle anyway.
          { path: '*', element: <NotFoundPage /> },
        ],
      },
      {
        path: 'dealer',
        element: <RequireRole roles={[ROLES.DEALER]} frame={AppShell} />,
        children: [
          {
            path: 'onboarding',
            element: <AppShell />,
            children: [
              {
                index: true,
                lazy: page(
                  () => import('./features/dealership/OnboardingPage.jsx'),
                  'OnboardingPage',
                ),
              },
            ],
          },
          {
            element: <RequireCompleteDealership />,
            children: [
              {
                element: <DealerShell />,
                children: [
                  {
                    index: true,
                    lazy: page(
                      () => import('./features/dashboard/OverviewPage.jsx'),
                      'OverviewPage',
                    ),
                  },
                  {
                    path: 'calendar',
                    lazy: page(
                      () => import('./features/dashboard/CalendarPage.jsx'),
                      'CalendarPage',
                    ),
                  },
                  {
                    path: 'earnings',
                    lazy: page(
                      () => import('./features/dashboard/EarningsPage.jsx'),
                      'EarningsPage',
                    ),
                  },
                  {
                    path: 'fleet',
                    lazy: page(() => import('./features/fleet/FleetPage.jsx'), 'FleetPage'),
                  },
                  {
                    path: 'fleet/new',
                    lazy: page(
                      () => import('./features/fleet/VehicleFormPage.jsx'),
                      'NewVehiclePage',
                    ),
                  },
                  {
                    path: 'fleet/:id/edit',
                    lazy: page(
                      () => import('./features/fleet/VehicleFormPage.jsx'),
                      'EditVehiclePage',
                    ),
                  },
                  {
                    path: 'requests',
                    lazy: page(
                      () => import('./features/bookings/RequestsPage.jsx'),
                      'RequestsPage',
                    ),
                  },
                  {
                    path: 'bookings',
                    lazy: page(
                      () => import('./features/bookings/DealerBookingsPage.jsx'),
                      'DealerBookingsPage',
                    ),
                  },
                  {
                    path: 'bookings/:id',
                    lazy: page(
                      () => import('./features/bookings/BookingPages.jsx'),
                      'DealerBookingPage',
                    ),
                  },
                  {
                    path: 'reviews',
                    lazy: page(
                      () => import('./features/reviews/DealerReviewsPage.jsx'),
                      'DealerReviewsPage',
                    ),
                  },
                  {
                    path: 'notifications',
                    lazy: page(
                      () => import('./features/notifications/NotificationsPage.jsx'),
                      'DealerNotificationsPage',
                    ),
                  },
                  {
                    path: 'profile',
                    lazy: page(
                      () => import('./features/dealership/DealershipProfilePage.jsx'),
                      'DealershipProfilePage',
                    ),
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        path: 'admin',
        element: <RequireRole roles={[ROLES.ADMIN]} frame={AppShell} />,
        children: [
          {
            element: <AdminShell />,
            children: [
              {
                index: true,
                lazy: page(
                  () => import('./features/admin/AdminOverviewPage.jsx'),
                  'AdminOverviewPage',
                ),
              },
              {
                path: 'users',
                lazy: page(() => import('./features/admin/UsersPage.jsx'), 'UsersPage'),
              },
              {
                path: 'listings',
                lazy: page(() => import('./features/admin/ListingsPage.jsx'), 'ListingsPage'),
              },
            ],
          },
        ],
      },
    ],
  },
];

/** The table without early loading, for tests that render routes. */
export const routes = createRoutes();

/** @param {import('@tanstack/react-query').QueryClient} queryClient */
export const createRouter = (queryClient) => createBrowserRouter(createRoutes(queryClient));
