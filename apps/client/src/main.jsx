import './styles/tokens.css';

import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';

import { ToastProvider } from './components/ui/index.js';
import { CompareProvider } from './features/compare/CompareContext.jsx';
import { createQueryClient } from './lib/queryClient.js';
import { ThemeProvider } from './lib/theme.jsx';
import { createRouter } from './router.jsx';

const queryClient = createQueryClient();
const router = createRouter(queryClient);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <CompareProvider>
            <RouterProvider router={router} />
          </CompareProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
);
