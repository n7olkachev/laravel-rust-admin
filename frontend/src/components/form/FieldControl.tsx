import { useState } from 'react';
import { ChevronDown, Eye, EyeOff, X } from 'lucide-react';
import type { FieldSchemaDto } from '../../api/types';
import type { FieldValue } from './values';

const CONTROL =
  'block w-full appearance-none rounded-lg border bg-white text-sm text-zinc-700 shadow-xs placeholder:text-zinc-400 ' +
  'disabled:cursor-not-allowed disabled:bg-zinc-50 disabled:text-zinc-500 disabled:shadow-none ' +
  'dark:bg-white/10 dark:text-zinc-300 dark:shadow-none dark:placeholder:text-zinc-400 dark:disabled:bg-white/[0.07] dark:disabled:text-zinc-400 ' +
  'focus:outline-2 focus:outline-offset-0';

const CONTROL_BORDER = 'border-zinc-200 border-b-zinc-300/80 focus:outline-[var(--admin-accent)] dark:border-white/10';

const CONTROL_INVALID = 'border-red-500 focus:outline-red-500 dark:border-red-400';

function controlClass(invalid: boolean, extra = ''): string {
  return `${CONTROL} ${invalid ? CONTROL_INVALID : CONTROL_BORDER} ${extra}`;
}

export function FieldControl({
  field,
  value,
  onChange,
  invalid = false,
  describedBy,
}: {
  field: FieldSchemaDto;
  value: FieldValue;
  onChange: (next: FieldValue) => void;
  invalid?: boolean;
  /** The ids of the field's description and error, for screen readers. */
  describedBy?: string;
}) {
  const id = `field-${field.name}`;
  const disabled = field.disabled || field.kind === 'readonly';
  const text = typeof value === 'string' ? value : '';

  const common = {
    id,
    name: field.name,
    disabled,
    'aria-invalid': invalid || undefined,
    'aria-describedby': describedBy,
    'aria-required': field.required || undefined,
  };

  switch (field.kind) {
    case 'toggle':
      return (
        <button
          {...common}
          type="button"
          role="switch"
          aria-checked={value === true}
          onClick={() => onChange(value !== true)}
          className={`admin-focus relative inline-flex h-5 w-8 shrink-0 cursor-pointer items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            value === true
              ? 'border-transparent bg-[var(--admin-accent)]'
              : 'border-transparent bg-zinc-800/15 dark:border-white/20 dark:bg-transparent'
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block size-3.5 rounded-full shadow-xs transition-transform ${
              value === true ? 'translate-x-[0.875rem] bg-[var(--admin-accent-fg)]' : 'translate-x-[0.125rem] bg-white'
            }`}
          />
        </button>
      );

    case 'checkbox':
      return (
        <input
          {...common}
          type="checkbox"
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
          className="size-[1.125rem] cursor-pointer rounded-[0.3rem] accent-[var(--admin-accent)] disabled:cursor-not-allowed"
        />
      );

    case 'textarea':
      return (
        <textarea
          {...common}
          rows={field.rows ?? 4}
          value={text}
          placeholder={field.placeholder ?? undefined}
          maxLength={field.max_length ?? undefined}
          onChange={(e) => onChange(e.target.value)}
          className={controlClass(invalid, 'resize-y px-3 py-2 leading-[1.375rem]')}
        />
      );

    case 'json':
      return (
        <textarea
          {...common}
          rows={field.rows ?? 6}
          value={text}
          spellCheck={false}
          placeholder={field.placeholder ?? '{}'}
          onChange={(e) => onChange(e.target.value)}
          className={controlClass(invalid, 'resize-y px-3 py-2 font-mono text-[13px] leading-5')}
        />
      );

    case 'select':
      return (
        <div className="relative">
          <select
            {...common}
            value={text}
            onChange={(e) => onChange(e.target.value)}
            className={controlClass(
              invalid,
              `h-10 cursor-pointer py-2 ps-3 pe-10 ${text === '' ? 'text-zinc-400 dark:text-zinc-400' : ''}`,
            )}
          >
            {(text === '' || field.nullable || !field.required) && (
              <option value="">{field.placeholder ?? 'Choose…'}</option>
            )}
            {field.options.map((option) => (
              <option
                key={option.value}
                value={option.value}
                className="text-zinc-800 dark:bg-zinc-700 dark:text-white"
              >
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
          />
        </div>
      );

    case 'radio':
      return (
        <div
          role="radiogroup"
          aria-labelledby={`${id}-label`}
          aria-describedby={describedBy}
          className="flex flex-col gap-3"
        >
          {field.options.map((option) => {
            const selected = text === option.value;
            return (
              <label key={option.value} className="flex cursor-pointer items-start gap-3">
                <input
                  type="radio"
                  name={field.name}
                  value={option.value}
                  checked={selected}
                  disabled={disabled}
                  onChange={() => onChange(option.value)}
                  className="mt-0.5 size-[1.125rem] cursor-pointer accent-[var(--admin-accent)] disabled:cursor-not-allowed"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-zinc-800 dark:text-white">{option.label}</span>
                  {option.description && <span className="admin-muted block text-sm">{option.description}</span>}
                </span>
              </label>
            );
          })}
        </div>
      );

    case 'tags':
      return (
        <TagsControl
          id={id}
          tags={Array.isArray(value) ? value : []}
          disabled={disabled}
          invalid={invalid}
          placeholder={field.placeholder}
          describedBy={describedBy}
          onChange={onChange}
        />
      );

    case 'password':
      return <PasswordControl common={common} text={text} invalid={invalid} field={field} onChange={onChange} />;

    default: {
      const type =
        field.kind === 'email'
          ? 'email'
          : field.kind === 'url'
            ? 'url'
            : field.kind === 'date'
              ? 'date'
              : field.kind === 'datetime' || field.kind === 'civil_datetime'
                ? 'datetime-local'
                : 'text';
      const numeric = field.kind === 'number' || field.kind === 'decimal';

      const input = (
        <input
          {...common}
          type={type}
          // A text control with a numeric keyboard: unlike `type="number"`, it never changes the
          // value on scroll, and it keeps exactly what was typed.
          inputMode={field.kind === 'number' ? 'numeric' : field.kind === 'decimal' ? 'decimal' : undefined}
          value={text}
          placeholder={field.placeholder ?? undefined}
          maxLength={field.max_length ?? undefined}
          autoComplete="off"
          onChange={(e) => onChange(e.target.value)}
          className={
            field.prefix || field.suffix
              ? `h-full w-full min-w-0 flex-1 bg-transparent px-3 text-sm text-zinc-700 placeholder:text-zinc-400 focus:outline-none disabled:cursor-not-allowed dark:text-zinc-300 ${numeric ? 'tabular-nums' : ''}`
              : controlClass(invalid, `h-10 px-3 py-2 ${numeric ? 'tabular-nums' : ''}`)
          }
        />
      );

      if (!field.prefix && !field.suffix) return input;

      return (
        <div
          className={`flex h-10 items-stretch overflow-hidden rounded-lg border bg-white shadow-xs focus-within:outline-2 focus-within:outline-offset-0 dark:bg-white/10 dark:shadow-none ${
            invalid
              ? 'border-red-500 focus-within:outline-red-500 dark:border-red-400'
              : 'border-zinc-200 border-b-zinc-300/80 focus-within:outline-[var(--admin-accent)] dark:border-white/10'
          } ${disabled ? 'bg-zinc-50 dark:bg-white/[0.07]' : ''}`}
        >
          {field.prefix && (
            <span className="admin-muted flex items-center border-e border-zinc-200 bg-zinc-800/[0.03] px-3 text-sm dark:border-white/10 dark:bg-white/5">
              {field.prefix}
            </span>
          )}
          {input}
          {field.suffix && (
            <span className="admin-muted flex items-center border-s border-zinc-200 bg-zinc-800/[0.03] px-3 text-sm dark:border-white/10 dark:bg-white/5">
              {field.suffix}
            </span>
          )}
        </div>
      );
    }
  }
}

function PasswordControl({
  common,
  text,
  invalid,
  field,
  onChange,
}: {
  common: Record<string, unknown>;
  text: string;
  invalid: boolean;
  field: FieldSchemaDto;
  onChange: (next: FieldValue) => void;
}) {
  const [revealed, setRevealed] = useState(false);

  return (
    <div className="relative">
      <input
        {...common}
        type={revealed ? 'text' : 'password'}
        value={text}
        placeholder={field.placeholder ?? undefined}
        autoComplete="new-password"
        onChange={(e) => onChange(e.target.value)}
        className={controlClass(invalid, 'h-10 py-2 ps-3 pe-10')}
      />
      <button
        type="button"
        onClick={() => setRevealed((shown) => !shown)}
        aria-label={revealed ? 'Hide password' : 'Show password'}
        aria-pressed={revealed}
        className="admin-focus absolute end-1.5 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:text-zinc-800 dark:hover:text-white"
      >
        {revealed ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

function TagsControl({
  id,
  tags,
  disabled,
  invalid,
  placeholder,
  describedBy,
  onChange,
}: {
  id: string;
  tags: string[];
  disabled: boolean;
  invalid: boolean;
  placeholder: string | null;
  describedBy?: string;
  onChange: (next: FieldValue) => void;
}) {
  const [draft, setDraft] = useState('');

  const commit = () => {
    const tag = draft.trim();
    setDraft('');
    if (tag && !tags.includes(tag)) onChange([...tags, tag]);
  };

  return (
    <div
      className={`flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border bg-white px-2 py-1.5 shadow-xs focus-within:outline-2 focus-within:outline-offset-0 dark:bg-white/10 dark:shadow-none ${
        invalid
          ? 'border-red-500 focus-within:outline-red-500 dark:border-red-400'
          : 'border-zinc-200 border-b-zinc-300/80 focus-within:outline-[var(--admin-accent)] dark:border-white/10'
      }`}
    >
      {tags.map((tag) => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 rounded-md bg-zinc-400/15 py-0.5 ps-2 pe-1 text-xs font-medium text-zinc-700 dark:bg-zinc-400/40 dark:text-zinc-200"
        >
          {tag}
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(tags.filter((other) => other !== tag))}
            aria-label={`Remove ${tag}`}
            className="cursor-pointer rounded-sm opacity-60 hover:opacity-100"
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        id={id}
        type="text"
        value={draft}
        disabled={disabled}
        aria-describedby={describedBy}
        placeholder={tags.length === 0 ? (placeholder ?? 'Type and press Enter') : undefined}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Backspace' && draft === '' && tags.length > 0) {
            onChange(tags.slice(0, -1));
          }
        }}
        onBlur={commit}
        className="min-w-24 flex-1 bg-transparent px-1 text-sm text-zinc-700 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-300"
      />
    </div>
  );
}
