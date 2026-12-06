import { ArrowLeft, House } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';

import { OutlineCar } from '../components/layout/OutlineCar.jsx';
import { Button, EyebrowRule } from '../components/ui/index.js';
import { homeForRole } from '../features/auth/redirects.js';
import { useMe } from '../features/auth/useAuth.js';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';

const AREA_LABELS = { '/dealer': 'Dealer dashboard', '/admin': 'Admin panel' };

/**
 * 404 for any address the app does not know: says what happened, shows the
 * address, and offers ways forward (home, back, the user's own area).
 */
export function NotFoundPage() {
  useDocumentTitle('Page not found');
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useMe();
  const area = user ? homeForRole(user.role) : '/';
  // history.state.idx is React Router's position in this tab's history.
  const canGoBack = (window.history.state?.idx ?? 0) > 0;

  return (
    <section
      aria-labelledby="not-found-title"
      data-testid="not-found-page"
      className="mx-auto grid w-full max-w-content flex-1 items-center gap-12 px-5 py-16 md:px-8 lg:grid-cols-2 lg:py-24"
    >
      <div className="flex flex-col gap-6">
        <p className="eyebrow flex items-center gap-3">
          <EyebrowRule />
          Error 404
        </p>
        <h1 id="not-found-title" className="heading text-display-sm md:text-display">
          Wrong turn
        </h1>
        <p className="max-w-prose text-fg-muted">
          We could not find a page at this address. It may have moved, or the link may have a typo.
        </p>
        <p className="text-meta text-fg-muted">
          <span className="sr-only">Address requested: </span>
          <code
            className="rounded-sm bg-surface-2 px-2 py-1 break-all text-fg-muted"
            data-testid="not-found-path"
          >
            {location.pathname}
          </code>
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Button to="/" data-testid="not-found-home">
            <House aria-hidden="true" className="size-4" />
            Go to the home page
          </Button>
          {area !== '/' && (
            <Button to={area} variant="secondary" data-testid="not-found-area">
              {AREA_LABELS[area]}
            </Button>
          )}
          {canGoBack && (
            <Button variant="ghost" onClick={() => navigate(-1)} data-testid="not-found-back">
              <ArrowLeft aria-hidden="true" className="size-4" />
              Go back
            </Button>
          )}
        </div>
      </div>
      <div className="relative order-first lg:order-last">
        <p
          aria-hidden="true"
          className="heading pointer-events-none absolute inset-x-0 top-0 text-center text-numeral text-surface-3 select-none"
        >
          404
        </p>
        <OutlineCar className="relative mx-auto max-w-lg pt-20 text-accent-fg md:pt-32" />
      </div>
    </section>
  );
}
