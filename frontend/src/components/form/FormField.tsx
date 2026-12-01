import { TriangleAlert } from 'lucide-react';
import type { FieldSchemaDto } from '../../api/types';
import { FieldControl } from './FieldControl';
import type { FieldValue } from './values';

/** A control with its label, description, and validation messages. */
export function FormField({
  field,
  value,
  onChange,
  errors,
}: {
  field: FieldSchemaDto;
  value: FieldValue;
  onChange: (next: FieldValue) => void;
  errors?: string[];
}) {
  const id = `field-${field.name}`;
  const invalid = Boolean(errors && errors.length > 0);
  const helperId = field.helper ? `${id}-description` : undefined;
  const errorId = invalid ? `${id}-error` : undefined;
  const describedBy = [helperId, errorId].filter(Boolean).join(' ') || undefined;

  const control = (
    <FieldControl field={field} value={value} onChange={onChange} invalid={invalid} describedBy={describedBy} />
  );

  const error = invalid && (
    <p
      id={errorId}
      role="alert"
      className="mt-2 flex items-start gap-1.5 text-sm font-medium text-red-500 dark:text-red-400"
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{errors?.join(' ')}</span>
    </p>
  );

  // A switch or a checkbox sits beside its label instead of under it.
  if (field.kind === 'toggle' || field.kind === 'checkbox') {
    const toggle = field.kind === 'toggle';
    return (
      <div>
        <div className={`flex items-start gap-3 ${toggle ? 'justify-between' : ''}`}>
          {!toggle && <div className="pt-0.5">{control}</div>}
          <div className="min-w-0">
            <label htmlFor={id} className="block cursor-pointer text-sm font-medium text-zinc-800 dark:text-white">
              {field.label}
            </label>
            {field.helper && (
              <p id={helperId} className="admin-muted mt-1 text-sm">
                {field.helper}
              </p>
            )}
          </div>
          {toggle && <div className="pt-0.5">{control}</div>}
        </div>
        {error}
      </div>
    );
  }

  return (
    <div>
      <label
        id={`${id}-label`}
        htmlFor={field.kind === 'radio' ? undefined : id}
        className="mb-2 block text-sm font-medium text-zinc-800 dark:text-white"
      >
        {field.label}
        {field.required && (
          <span className="ms-0.5 text-red-500 dark:text-red-400" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {control}
      {field.helper && (
        <p id={helperId} className="admin-muted mt-2 text-sm">
          {field.helper}
        </p>
      )}
      {error}
    </div>
  );
}
