import { Lock } from 'lucide-react';

import { Button, EmptyState } from '../components/ui/index.js';
import { homeForRole } from '../features/auth/redirects.js';
import { useMe } from '../features/auth/useAuth.js';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';

/** Signed in, but this area belongs to another role. */
export function ForbiddenPage() {
  useDocumentTitle('No access');
  const { user } = useMe();
  return (
    <div className="mx-auto flex w-full max-w-content flex-1 items-center px-5 py-16 md:px-8">
      <EmptyState
        icon={Lock}
        className="w-full"
        data-testid="forbidden-page"
        title="This area is not for your account"
        description="You are signed in, but this page belongs to a different kind of account."
        action={
          <Button to={user ? homeForRole(user.role) : '/'} data-testid="forbidden-home">
            Take me to my home page
          </Button>
        }
      />
    </div>
  );
}
