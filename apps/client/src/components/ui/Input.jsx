import { cn } from '../../lib/cn.js';
import { CONTROL_CLASSES, Field, useFieldIds } from './Field.jsx';

/**
 * Labelled text input, 48 px (DESIGN_SYSTEM 7). Works with react-hook-form's
 * register(): ref, name, onChange and onBlur pass straight through.
 * @param {{ label: string, hint?: string, error?: string, className?: string,
 *   inputClassName?: string } & Record<string, any>} props
 */
export function Input({ label, hint, error, className, inputClassName, id, ref, ...props }) {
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
      <input
        ref={ref}
        id={ids.controlId}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        className={cn(CONTROL_CLASSES, 'h-control', inputClassName)}
        {...props}
      />
    </Field>
  );
}
