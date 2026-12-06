import { CircleAlert } from 'lucide-react';

/**
 * Form-level error above the fields (messages without a field of their own).
 * @param {{ message: string | null | undefined, testId: string }} props
 */
export function FormAlert({ message, testId }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      data-testid={testId}
      className="flex items-start gap-2 rounded-sm border border-danger p-3 text-sm text-danger"
    >
      <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{message}</span>
    </p>
  );
}
