import { CircleAlert } from 'lucide-react';

import { Button } from './Button.jsx';
import { EmptyState } from './EmptyState.jsx';

/**
 * A failed load: friendly message and a retry (CLAUDE.md 6).
 * @param {{ title?: string, description?: string, onRetry: () => void, testId: string,
 *   className?: string }} props
 */
export function ErrorState({
  title = 'This did not load',
  description = 'Check your connection and try again.',
  onRetry,
  testId,
  className,
}) {
  return (
    <EmptyState
      icon={CircleAlert}
      className={className}
      data-testid={testId}
      title={title}
      description={description}
      action={
        <Button variant="secondary" onClick={() => onRetry()} data-testid={`${testId}-retry`}>
          Try again
        </Button>
      }
    />
  );
}
