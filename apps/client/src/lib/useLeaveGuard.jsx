import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router';

import { Button, Modal } from '../components/ui/index.js';

/**
 * Asks before leaving a page with unsaved changes: in-app navigation shows a dialog,
 * closing or reloading the tab shows the browser's own prompt.
 * Call allowNavigation() right before navigating after a successful save, because the
 * form's "dirty" flag only clears on the next render.
 * @param {boolean} dirty
 */
export function useLeaveGuard(dirty) {
  const allowed = useRef(false);
  const blocker = useBlocker(() => dirty && !allowed.current);

  useEffect(() => {
    allowed.current = false;
    if (!dirty) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  return {
    blocker,
    allowNavigation: () => {
      allowed.current = true;
    },
  };
}

/**
 * The in-app "leave without saving?" dialog for useLeaveGuard's blocker.
 * @param {{ blocker: ReturnType<typeof useBlocker>, description?: string }} props
 */
export function LeaveGuardDialog({
  blocker,
  description = 'Your changes on this step have not been saved.',
}) {
  const open = blocker.state === 'blocked';
  return (
    <Modal
      open={open}
      onClose={() => blocker.reset?.()}
      title="Leave without saving?"
      description={description}
      data-testid="leave-guard"
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => blocker.reset?.()}
            data-testid="leave-guard-stay"
          >
            Stay on this page
          </Button>
          <Button
            variant="danger"
            onClick={() => blocker.proceed?.()}
            data-testid="leave-guard-leave"
          >
            Leave without saving
          </Button>
        </>
      }
    />
  );
}
