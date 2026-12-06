import { cn } from '../../lib/cn.js';
import { CONTROL_CLASSES, Field, useFieldIds } from './Field.jsx';

/**
 * Labelled multi-line input. Shows "n / max" when maxLength is set.
 * @param {{ label: string, hint?: string, error?: string, rows?: number } & Record<string, any>} props
 */
export function Textarea({ label, hint, error, className, id, rows = 4, ref, ...props }) {
  const ids = useFieldIds({ id, name: props.name, hint, error });
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      required={props.required}
      className={className}
      {...ids}
    >
      <textarea
        ref={ref}
        id={ids.controlId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        className={cn(CONTROL_CLASSES, 'min-h-control resize-y py-3')}
        {...props}
      />
    </Field>
  );
}
