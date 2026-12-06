import { Heart } from 'lucide-react';

import { Button, EmptyState, PageHeader } from '../../components/ui/index.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { CarGrid } from '../search/CarGrid.jsx';
import { useFavourites } from './useFavourites.js';

const SKELETON_CARDS = 3;

/** /saved: the customer's saved cars, newest save first (PRD 5.12). */
export function SavedPage() {
  useDocumentTitle('Saved cars');
  const favourites = useFavourites();
  const total = favourites.data?.total ?? 0;

  return (
    <div
      className="mx-auto flex w-full max-w-content flex-col gap-8 px-5 py-8 md:px-8 md:py-12"
      data-testid="saved-page"
    >
      <PageHeader
        title="Saved cars"
        description={total > 0 ? `${total} ${total === 1 ? 'car' : 'cars'}` : undefined}
      />
      <CarGrid
        query={favourites}
        pageSize={SKELETON_CARDS}
        testId="saved-list"
        empty={
          <EmptyState
            icon={Heart}
            title="No saved cars yet"
            description="Tap the heart on any car to keep it here for later."
            action={
              <Button to="/cars" data-testid="saved-empty-find">
                Find a car
              </Button>
            }
            data-testid="saved-empty"
          />
        }
      />
    </div>
  );
}
