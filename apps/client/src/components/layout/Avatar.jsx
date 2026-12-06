import { cn } from '../../lib/cn.js';
import { monogram } from '../ui/index.js';

/** The user's photo, or their initials on a surface tile. Decorative next to their name. */
export function Avatar({ user, className }) {
  if (user.avatarUrl) {
    return (
      <img
        src={user.avatarUrl}
        alt=""
        className={cn('size-8 rounded-sm object-cover', className)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        'font-wide inline-flex size-8 items-center justify-center rounded-sm bg-surface-3 text-label font-bold text-fg-muted',
        className,
      )}
    >
      {monogram(user.fullName)}
    </span>
  );
}
