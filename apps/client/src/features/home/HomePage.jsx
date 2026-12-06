import { OutlineCar } from '../../components/layout/OutlineCar.jsx';
import { Button, EyebrowRule } from '../../components/ui/index.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { homeForRole } from '../auth/redirects.js';
import { useMe } from '../auth/useAuth.js';

/**
 * Home hero. Phase 8 adds the search panel, categories, top rated cars and the
 * rest of the home page; this keeps the entry point and sign-up paths working.
 */
export function HomePage() {
  useDocumentTitle();
  const { user } = useMe();
  const area = user ? homeForRole(user.role) : null;

  return (
    <section
      aria-labelledby="home-title"
      className="mx-auto grid w-full max-w-content flex-1 items-center gap-12 px-5 py-16 md:px-8 lg:grid-cols-2 lg:py-24"
    >
      <div className="flex flex-col gap-6">
        <p className="eyebrow flex items-center gap-3">
          <EyebrowRule />
          Car rental from trusted dealerships
        </p>
        <h1 id="home-title" className="heading text-display-sm md:text-display">
          The right car, the real price
        </h1>
        <p className="max-w-prose text-fg-muted">
          Compare cars from dealerships across Pakistan, self-drive or with a driver, and see the
          full trip total before you book.
        </p>
        <div className="flex flex-wrap gap-3">
          {!user && (
            <>
              <Button to="/signup" data-testid="home-signup">
                Create an account
              </Button>
              <Button to="/signup?role=dealer" variant="secondary" data-testid="home-list-fleet">
                List your fleet
              </Button>
            </>
          )}
          {area && area !== '/' && (
            <Button to={area} data-testid="home-area">
              {area === '/dealer' ? 'Open dealer dashboard' : 'Open admin panel'}
            </Button>
          )}
        </div>
      </div>
      <OutlineCar className="mx-auto max-w-xl text-accent-fg" />
    </section>
  );
}
