import { Outlet } from 'react-router';

import { Footer } from './Footer.jsx';
import { Header } from './Header.jsx';

/**
 * Public and customer pages: header, page, footer. Printing (receipts) shows the page only.
 * @param {{ children?: import('react').ReactNode }} props children replace the route outlet
 */
export function AppShell({ children }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        data-testid="skip-to-content"
        className="sr-only z-(--z-toast) rounded-sm bg-accent px-4 py-3 text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <div className="contents print:hidden">
        <Header />
      </div>
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        {children ?? <Outlet />}
      </main>
      <div className="contents print:hidden">
        <Footer />
      </div>
    </div>
  );
}
