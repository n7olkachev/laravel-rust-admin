import { useEffect, useState } from 'react';
import type { ActionSchemaDto } from '../../api/types';
import { FormField } from '../form/FormField';
import { toFieldValue, toSubmittedValue, type FormValues } from '../form/values';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

/**
 * Asks before an action runs. It shows the action's confirmation text, and collects the fields
 * the action declares, such as a reason.
 */
export function ActionModal({
  action,
  summary,
  busy,
  onClose,
  onConfirm,
}: {
  /** The action to confirm, or `null` while no action is pending. */
  action: ActionSchemaDto | null;
  /** What the action is about to run on, such as `3 posts`. */
  summary: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (data: Record<string, unknown>) => void;
}) {
  const [values, setValues] = useState<FormValues>({});
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (!action) return;
    const initial: FormValues = {};
    for (const field of action.fields) {
      initial[field.name] = toFieldValue(field, field.default_value);
    }
    setValues(initial);
    setErrors({});
  }, [action]);

  if (!action) return null;

  const submit = () => {
    const data: Record<string, unknown> = {};
    const problems: Record<string, string[]> = {};

    for (const field of action.fields) {
      const submitted = toSubmittedValue(field, values[field.name] ?? '');
      if (!submitted.ok) {
        problems[field.name] = [submitted.error];
      } else if (field.required && (submitted.value === null || submitted.value === '')) {
        problems[field.name] = [`${field.label} is required.`];
      } else {
        data[field.name] = submitted.value;
      }
    }

    setErrors(problems);
    if (Object.keys(problems).length === 0) onConfirm(data);
  };

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title={action.confirmation?.title ?? action.label}
      description={action.confirmation?.description ?? `This will run on ${summary}.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={action.destructive ? 'danger' : 'primary'} loading={busy} onClick={submit}>
            {action.confirmation?.confirm_label ?? action.label}
          </Button>
        </>
      }
    >
      {action.fields.length > 0 && (
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {action.fields.map((field) => (
            <FormField
              key={field.name}
              field={field}
              value={values[field.name] ?? toFieldValue(field, null)}
              errors={errors[field.name]}
              onChange={(next) => setValues((current) => ({ ...current, [field.name]: next }))}
            />
          ))}
          {/* Lets Enter in a field submit the form. */}
          <button type="submit" hidden />
        </form>
      )}
    </Modal>
  );
}
