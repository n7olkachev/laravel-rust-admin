import type { FieldSchemaDto } from '../../api/types';

/**
 * What a form control holds while the user edits it. Text-like controls hold the string as
 * typed, including numbers and JSON, so a half-typed value is never lost or reformatted.
 */
export type FieldValue = string | boolean | string[];

export type FormValues = Record<string, FieldValue>;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** An instant such as `2026-12-02T09:30:00Z`, as the `datetime-local` control's local time. */
function instantToLocalInput(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function emptyValue(field: FieldSchemaDto): FieldValue {
  switch (field.kind) {
    case 'toggle':
    case 'checkbox':
      return false;
    case 'tags':
      return [];
    default:
      return '';
  }
}

/** Turns a value from a record, or a field's default, into what the field's control holds. */
export function toFieldValue(field: FieldSchemaDto, raw: unknown): FieldValue {
  if (raw === null || raw === undefined) return emptyValue(field);

  switch (field.kind) {
    case 'toggle':
    case 'checkbox':
      return raw === true || raw === 1 || raw === 'true' || raw === '1';
    case 'tags':
      return Array.isArray(raw)
        ? raw.map(String)
        : String(raw)
            .split(',')
            .map((tag) => tag.trim())
            .filter(Boolean);
    case 'json':
      return typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2);
    case 'datetime':
      return instantToLocalInput(String(raw));
    case 'civil_datetime':
      return String(raw).slice(0, 16);
    case 'date':
      return String(raw).slice(0, 10);
    default:
      return typeof raw === 'object' ? JSON.stringify(raw) : String(raw);
  }
}

export type Submitted = { ok: true; value: unknown } | { ok: false; error: string };

/** Turns what a control holds into the JSON value the server validates. */
export function toSubmittedValue(field: FieldSchemaDto, value: FieldValue): Submitted {
  if (typeof value === 'boolean' || Array.isArray(value)) {
    return { ok: true, value };
  }

  const text = field.kind === 'textarea' || field.kind === 'json' || field.kind === 'password' ? value : value.trim();

  if (text.trim() === '') {
    // An empty control is `null`, which is also what Laravel's `ConvertEmptyStringsToNull` makes
    // of an empty string. The server decides whether that's an error, so the message the user
    // sees always matches the rules that ran.
    return { ok: true, value: null };
  }

  switch (field.kind) {
    case 'number':
    case 'decimal': {
      const number = Number(text);
      if (Number.isNaN(number)) return { ok: false, error: `${field.label} must be a number.` };
      if (field.min !== null && number < field.min) {
        return { ok: false, error: `${field.label} must be at least ${field.min}.` };
      }
      if (field.max !== null && number > field.max) {
        return { ok: false, error: `${field.label} must be at most ${field.max}.` };
      }
      // A decimal stays a string, so a value such as 0.1 reaches the server exactly as typed.
      // So does an integer past 2^53, which a JSON number can't hold exactly.
      const exact = field.kind === 'number' && Number.isSafeInteger(number);
      return { ok: true, value: exact ? number : text };
    }
    case 'datetime': {
      const date = new Date(text);
      if (Number.isNaN(date.getTime())) return { ok: false, error: `${field.label} isn't a valid date and time.` };
      return { ok: true, value: date.toISOString() };
    }
    case 'civil_datetime':
      return { ok: true, value: text.length === 16 ? `${text}:00` : text };
    case 'json':
      try {
        return { ok: true, value: JSON.parse(text) };
      } catch {
        return { ok: false, error: `${field.label} isn't valid JSON.` };
      }
    default:
      return { ok: true, value: text };
  }
}

/** Whether the form shows the field when creating (`true`) or editing (`false`) a record. */
export function isFieldVisible(field: FieldSchemaDto, creating: boolean): boolean {
  if (creating && field.edit_only) return false;
  if (!creating && field.create_only) return false;
  return true;
}

/** Whether the field's value is sent to the server. */
export function isFieldSubmitted(field: FieldSchemaDto): boolean {
  return field.kind !== 'readonly' && !field.disabled;
}
