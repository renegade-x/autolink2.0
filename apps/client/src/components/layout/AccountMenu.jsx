import { ROLES } from '@autolink/shared';
import {
  CalendarDays,
  ChevronDown,
  Heart,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';

import { homeForRole } from '../../features/auth/redirects.js';
import { useLogout } from '../../features/auth/useAuth.js';
import { cn } from '../../lib/cn.js';
import { useTheme } from '../../lib/theme.jsx';
import { SegmentedControl } from '../ui/index.js';
import { Avatar } from './Avatar.jsx';

const THEME_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
];

const ITEM =
  'flex min-h-touch w-full items-center gap-3 rounded-sm px-3 text-sm text-fg hover:bg-surface-2';

/** Closes the panel on Escape (focus back to the button) and on outside clicks. */
function useDismiss(open, setOpen, rootRef, buttonRef) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [open, setOpen, rootRef, buttonRef]);
}

/**
 * Signed-in account menu: name, the user's area, theme choice and log out.
 * A disclosure (button + panel), so Tab works normally inside it.
 * @param {{ user: import('../../features/auth/useAuth.js').User }} props
 */
export function AccountMenu({ user }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const { choice, setChoice } = useTheme();
  const logout = useLogout();
  useDismiss(open, setOpen, rootRef, buttonRef);

  const area = homeForRole(user.role);
  const onLogout = () => logout.mutate();

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        data-testid="account-menu-button"
        className="flex min-h-touch items-center gap-2 rounded-sm px-2 hover:bg-surface-2"
      >
        <Avatar user={user} />
        <span className="hidden max-w-40 truncate text-sm font-semibold md:inline">
          {user.fullName}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn('size-4 transition-transform', open && 'rotate-180')}
        />
        <span className="sr-only">Account menu</span>
      </button>
      {open && (
        <div
          id={panelId}
          data-testid="account-menu"
          className="absolute right-0 z-(--z-dropdown) mt-2 flex w-72 flex-col gap-1 rounded-md border border-hairline bg-surface-1 p-2 animate-fade-in"
        >
          <div className="flex flex-col px-3 py-2">
            <span className="truncate text-sm font-semibold">{user.fullName}</span>
            <span className="truncate text-meta text-fg-muted">{user.email}</span>
          </div>
          {area !== '/' && (
            <Link
              to={area}
              className={ITEM}
              onClick={() => setOpen(false)}
              data-testid="account-menu-area"
            >
              {user.role === ROLES.ADMIN ? (
                <ShieldCheck aria-hidden="true" className="size-4" />
              ) : (
                <LayoutDashboard aria-hidden="true" className="size-4" />
              )}
              {user.role === ROLES.ADMIN ? 'Admin panel' : 'Dealer dashboard'}
            </Link>
          )}
          {user.role === ROLES.CUSTOMER && (
            <Link
              to="/bookings"
              className={ITEM}
              onClick={() => setOpen(false)}
              data-testid="account-menu-bookings"
            >
              <CalendarDays aria-hidden="true" className="size-4" />
              My bookings
            </Link>
          )}
          {user.role === ROLES.CUSTOMER && (
            <Link
              to="/saved"
              className={ITEM}
              onClick={() => setOpen(false)}
              data-testid="account-menu-saved"
            >
              <Heart aria-hidden="true" className="size-4" />
              Saved cars
            </Link>
          )}
          <SegmentedControl
            label="Theme"
            name="theme"
            options={THEME_OPTIONS}
            value={choice}
            onChange={setChoice}
            className="border-t border-hairline px-3 pt-3 pb-2"
          />
          <button
            type="button"
            className={cn(ITEM, 'border-t border-hairline')}
            onClick={onLogout}
            disabled={logout.isPending}
            data-testid="account-menu-logout"
          >
            <LogOut aria-hidden="true" className="size-4" />
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
