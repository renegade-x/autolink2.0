import { ChevronDown } from 'lucide-react';

import { cn } from '../../lib/cn.js';
import { CONTROL_CLASSES, Field, useFieldIds } from './Field.jsx';

/**
 * Labelled native select (keeps keyboard and screen-reader behaviour for free).
 * @param {{ label: string, options: Array<{ value: string, label: string }>,
 *   placeholder?: string, hint?: string, error?: string } & Record<string, any>} props
 */
export function Select({ label, options, placeholder, hint, error, className, id, ref, ...props }) {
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
      <div className="relative">
        <select
          ref={ref}
          id={ids.controlId}
          aria-invalid={error ? true : undefined}
          aria-describedby={ids.describedBy}
          className={cn(CONTROL_CLASSES, 'h-control cursor-pointer appearance-none pr-11')}
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-fg-muted"
        />
      </div>
    </Field>
  );
}
