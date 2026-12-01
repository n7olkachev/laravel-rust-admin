import { describe, expect, it } from 'vitest';
import type { FieldKind, FieldSchemaDto } from '../../api/types';
import { isFieldSubmitted, isFieldVisible, toFieldValue, toSubmittedValue } from './values';

function field(kind: FieldKind, overrides: Partial<FieldSchemaDto> = {}): FieldSchemaDto {
  return {
    name: 'value',
    label: 'Value',
    kind,
    required: false,
    nullable: false,
    disabled: false,
    placeholder: null,
    helper: null,
    prefix: null,
    suffix: null,
    rows: null,
    min: null,
    max: null,
    max_length: null,
    column_span: 1,
    default_value: null,
    options: [],
    create_only: false,
    edit_only: false,
    ...overrides,
  };
}

describe('toFieldValue', () => {
  it('gives an empty control for a missing value', () => {
    expect(toFieldValue(field('text'), null)).toBe('');
    expect(toFieldValue(field('number'), undefined)).toBe('');
    expect(toFieldValue(field('toggle'), null)).toBe(false);
    expect(toFieldValue(field('tags'), null)).toEqual([]);
  });

  it('reads booleans however they were stored', () => {
    expect(toFieldValue(field('toggle'), true)).toBe(true);
    expect(toFieldValue(field('checkbox'), 1)).toBe(true);
    expect(toFieldValue(field('toggle'), 'true')).toBe(true);
    expect(toFieldValue(field('toggle'), 0)).toBe(false);
    expect(toFieldValue(field('toggle'), 'false')).toBe(false);
  });

  it('keeps numbers as the text the user will edit', () => {
    expect(toFieldValue(field('number'), 42)).toBe('42');
    expect(toFieldValue(field('decimal'), '19.90')).toBe('19.90');
  });

  it('reads tags from a list or from comma-separated text', () => {
    expect(toFieldValue(field('tags'), ['rust', 'php'])).toEqual(['rust', 'php']);
    expect(toFieldValue(field('tags'), 'rust, php,')).toEqual(['rust', 'php']);
  });

  it('prints JSON for editing', () => {
    expect(toFieldValue(field('json'), { theme: 'dark' })).toBe('{\n  "theme": "dark"\n}');
    expect(toFieldValue(field('json'), '{"raw":true}')).toBe('{"raw":true}');
  });

  it('cuts dates down to what their controls hold', () => {
    expect(toFieldValue(field('date'), '2026-12-02T00:00:00Z')).toBe('2026-12-02');
    expect(toFieldValue(field('civil_datetime'), '2026-12-02T10:30:45')).toBe('2026-12-02T10:30');
  });

  it('is empty for an instant that is not a date', () => {
    expect(toFieldValue(field('datetime'), 'not a date')).toBe('');
  });
});

describe('toSubmittedValue', () => {
  it('submits an empty control as null, whatever its kind', () => {
    for (const kind of ['text', 'email', 'number', 'decimal', 'select', 'date', 'datetime', 'json'] as const) {
      expect(toSubmittedValue(field(kind), '')).toEqual({ ok: true, value: null });
    }
    expect(toSubmittedValue(field('textarea'), '  \n ')).toEqual({ ok: true, value: null });
  });

  it('trims text, but not what is written in a text area', () => {
    expect(toSubmittedValue(field('text'), '  Ada  ')).toEqual({ ok: true, value: 'Ada' });
    expect(toSubmittedValue(field('textarea'), '  indented\n')).toEqual({ ok: true, value: '  indented\n' });
  });

  it('submits a whole number as a number', () => {
    expect(toSubmittedValue(field('number'), '42')).toEqual({ ok: true, value: 42 });
    expect(toSubmittedValue(field('number'), '-7')).toEqual({ ok: true, value: -7 });
  });

  it('submits a number a double cannot hold as its digits', () => {
    expect(toSubmittedValue(field('number'), '9007199254740993')).toEqual({ ok: true, value: '9007199254740993' });
  });

  it('submits a decimal exactly as typed', () => {
    expect(toSubmittedValue(field('decimal'), '0.10')).toEqual({ ok: true, value: '0.10' });
  });

  it('rejects text in a number field', () => {
    expect(toSubmittedValue(field('number'), 'twelve')).toEqual({ ok: false, error: 'Value must be a number.' });
    expect(toSubmittedValue(field('decimal'), '1,5')).toEqual({ ok: false, error: 'Value must be a number.' });
  });

  it('checks the bounds of a number', () => {
    const bounded = field('number', { min: 0, max: 10 });
    expect(toSubmittedValue(bounded, '-1')).toEqual({ ok: false, error: 'Value must be at least 0.' });
    expect(toSubmittedValue(bounded, '11')).toEqual({ ok: false, error: 'Value must be at most 10.' });
    expect(toSubmittedValue(bounded, '10')).toEqual({ ok: true, value: 10 });
  });

  it('parses JSON, and says when it cannot', () => {
    expect(toSubmittedValue(field('json'), '{"theme":"dark"}')).toEqual({ ok: true, value: { theme: 'dark' } });
    expect(toSubmittedValue(field('json'), '{theme}')).toEqual({ ok: false, error: "Value isn't valid JSON." });
  });

  it('submits an instant in UTC, at the moment the user picked', () => {
    const picked = toFieldValue(field('datetime'), '2026-12-02T09:30:00Z');
    const submitted = toSubmittedValue(field('datetime'), picked);

    expect(submitted.ok).toBe(true);
    if (submitted.ok) {
      expect(String(submitted.value).endsWith('Z')).toBe(true);
      expect(new Date(String(submitted.value)).getTime()).toBe(new Date('2026-12-02T09:30:00Z').getTime());
    }
  });

  it('submits a wall-clock time exactly as picked', () => {
    expect(toSubmittedValue(field('civil_datetime'), '2026-12-02T10:30')).toEqual({
      ok: true,
      value: '2026-12-02T10:30:00',
    });
  });

  it('passes switches and tags through', () => {
    expect(toSubmittedValue(field('toggle'), true)).toEqual({ ok: true, value: true });
    expect(toSubmittedValue(field('tags'), ['rust'])).toEqual({ ok: true, value: ['rust'] });
  });
});

describe('isFieldVisible', () => {
  it('shows a create-only field only on a new record', () => {
    const password = field('password', { create_only: true });
    expect(isFieldVisible(password, true)).toBe(true);
    expect(isFieldVisible(password, false)).toBe(false);
  });

  it('shows an edit-only field only on an existing record', () => {
    const slug = field('text', { edit_only: true });
    expect(isFieldVisible(slug, true)).toBe(false);
    expect(isFieldVisible(slug, false)).toBe(true);
  });
});

describe('isFieldSubmitted', () => {
  it('leaves out what the user cannot change', () => {
    expect(isFieldSubmitted(field('text'))).toBe(true);
    expect(isFieldSubmitted(field('readonly'))).toBe(false);
    expect(isFieldSubmitted(field('text', { disabled: true }))).toBe(false);
  });
});
