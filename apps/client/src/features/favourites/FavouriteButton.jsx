import { ROLES, vehicleTitle } from '@autolink/shared';
import { Heart } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';

import { cn } from '../../lib/cn.js';
import { loginPathFor } from '../auth/redirects.js';
import { useMe } from '../auth/useAuth.js';
import { useFavouriteIds, useToggleFavourite } from './useFavourites.js';

const LOOKS = {
  /** On a card photo: icon on the photo scrim. */
  overlay: 'size-touch rounded-sm bg-scrim text-on-photo hover:opacity-90',
  /** Next to a title: a quiet outlined button. */
  inline:
    'min-h-touch min-w-touch gap-2 rounded-sm border border-hairline px-3 text-sm font-semibold hover:bg-surface-2',
};

/**
 * Save / unsave a car (PRD 5.12). Guests go to log in and come back; dealers and
 * admins see no heart (only customers save cars).
 * @param {{ car: Record<string, any>, look?: keyof LOOKS, className?: string }} props
 */
export function FavouriteButton({ car, look = 'overlay', className }) {
  const { user } = useMe();
  const navigate = useNavigate();
  const location = useLocation();
  const savedIds = useFavouriteIds();
  const toggle = useToggleFavourite();
  if (user && user.role !== ROLES.CUSTOMER) return null;

  const saved = savedIds.has(car.id);
  const title = vehicleTitle(car);
  const onClick = () => {
    if (!user) navigate(loginPathFor(location));
    else toggle.mutate({ car, save: !saved });
  };

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? `Remove ${title} from saved cars` : `Save ${title}`}
      title={saved ? 'Saved' : 'Save'}
      onClick={onClick}
      className={cn(
        'relative z-(--z-raised) inline-flex items-center justify-center transition-colors duration-(--duration-fast)',
        LOOKS[look],
        className,
      )}
      data-testid={`favourite-${car.id}`}
    >
      <Heart aria-hidden="true" className={cn('size-5', saved && 'fill-current')} />
      {look === 'inline' && <span>{saved ? 'Saved' : 'Save'}</span>}
    </button>
  );
}
