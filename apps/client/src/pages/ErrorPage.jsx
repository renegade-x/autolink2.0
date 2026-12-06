import { RotateCw, TriangleAlert } from 'lucide-react';
import { isRouteErrorResponse, useRouteError } from 'react-router';

import { Button, Logo } from '../components/ui/index.js';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';
import { NotFoundPage } from './NotFoundPage.jsx';

/**
 * Route error boundary (ARCHITECTURE 10): a friendly message with a retry, never
 * a raw stack. In development the error text is shown below to speed up fixing.
 */
export function ErrorPage() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;
  return <UnexpectedError error={error} />;
}

function UnexpectedError({ error }) {
  useDocumentTitle('Something went wrong');
  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center gap-8 px-5 py-16"
      data-testid="error-page"
    >
      <Logo />
      <section
        aria-labelledby="error-title"
        className="flex w-full max-w-auth flex-col gap-5 rounded-md border border-hairline bg-surface-1 p-6 md:p-8"
      >
        <TriangleAlert aria-hidden="true" className="size-8 text-warning" />
        <h1 id="error-title" className="heading text-h2-sm">
          Something went wrong
        </h1>
        <p className="text-sm text-fg-muted">
          This page hit a problem on our side. Reloading usually fixes it; if not, try again in a
          few minutes.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => window.location.reload()} data-testid="error-retry">
            <RotateCw aria-hidden="true" className="size-4" />
            Try again
          </Button>
          {/* A full page load, so a broken client-side state is not carried over. */}
          <Button
            variant="secondary"
            onClick={() => window.location.assign('/')}
            data-testid="error-home"
          >
            Go to the home page
          </Button>
        </div>
        {import.meta.env.DEV && error instanceof Error && (
          <details className="text-meta text-fg-muted">
            <summary className="cursor-pointer">Details (development only)</summary>
            <pre className="mt-2 overflow-x-auto whitespace-pre-wrap">{error.message}</pre>
          </details>
        )}
      </section>
    </div>
  );
}
