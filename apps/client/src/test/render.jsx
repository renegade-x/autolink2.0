/**
 * Renders UI with the app's providers and an in-memory router.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { ToastProvider } from '../components/ui/index.js';
import { CompareProvider } from '../features/compare/CompareContext.jsx';
import { queryKeys } from '../lib/queryKeys.js';
import { ThemeProvider } from '../lib/theme.jsx';

/**
 * @param {import('react').ReactNode | import('react-router').RouteObject[]} uiOrRoutes
 * @param {{ path?: string, user?: object | null }} [options] user preloads the session (null = guest)
 */
export function renderWithApp(uiOrRoutes, { path = '/', user } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: 0 } },
  });
  if (user !== undefined) queryClient.setQueryData(queryKeys.me, user);
  const routes = Array.isArray(uiOrRoutes) ? uiOrRoutes : [{ path: '*', element: uiOrRoutes }];
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const result = render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <CompareProvider>
            <RouterProvider router={router} />
          </CompareProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
  return { ...result, router, queryClient };
}
