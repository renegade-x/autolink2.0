import { ROLES, USER_STATUS } from '@autolink/shared';
import { useState } from 'react';

import { Button, Modal, useToast } from '../../components/ui/index.js';
import { errorMessage } from '../../lib/api.js';
import { useSetUserStatus } from './useAdmin.js';

/**
 * Suspend (after a confirm) or reactivate one account. Admin accounts get no button.
 * @param {{ user: Record<string, any> }} props
 */
export function UserStatusAction({ user }) {
  const toast = useToast();
  const setStatus = useSetUserStatus();
  const [confirming, setConfirming] = useState(false);
  if (user.role === ROLES.ADMIN) return null;

  const tid = (part) => `admin-user-${part}-${user.id}`;
  const change = (status) =>
    setStatus.mutate(
      { id: user.id, status },
      {
        onSuccess: () =>
          toast.success(
            status === USER_STATUS.SUSPENDED
              ? `${user.fullName} is suspended and signed out everywhere.`
              : `${user.fullName} can sign in again.`,
          ),
        onError: (error) => toast.error(errorMessage(error)),
        onSettled: () => setConfirming(false),
      },
    );

  if (user.status === USER_STATUS.SUSPENDED) {
    return (
      <Button
        variant="secondary"
        size="sm"
        loading={setStatus.isPending}
        onClick={() => change(USER_STATUS.ACTIVE)}
        data-testid={tid('reactivate')}
      >
        Reactivate
      </Button>
    );
  }
  return (
    <>
      <Button
        variant="danger"
        size="sm"
        onClick={() => setConfirming(true)}
        data-testid={tid('suspend')}
      >
        Suspend
      </Button>
      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Suspend ${user.fullName}?`}
        description="They are signed out on every device and cannot sign in until you reactivate the account. Their bookings and listings stay as they are."
        data-testid={tid('suspend-dialog')}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setConfirming(false)}
              data-testid={tid('suspend-cancel')}
            >
              Keep active
            </Button>
            <Button
              variant="danger"
              loading={setStatus.isPending}
              onClick={() => change(USER_STATUS.SUSPENDED)}
              data-testid={tid('suspend-confirm')}
            >
              Suspend account
            </Button>
          </>
        }
      />
    </>
  );
}
