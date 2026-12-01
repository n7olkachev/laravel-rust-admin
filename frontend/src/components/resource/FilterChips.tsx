import { useState } from 'react';
import { Check, CirclePlus, X } from 'lucide-react';
import type { FilterSchemaDto } from '../../api/types';
import { formatDate } from '../../format';
import { Button } from '../ui/Button';
import { Dropdown, DropdownItem, DropdownSeparator } from '../ui/Dropdown';

/** What a filter's chip shows for its current value, such as an option's label. */
function describe(filter: FilterSchemaDto, value: string): string {
  const control = filter.control;
  switch (control.kind) {
    case 'select':
      return control.options.find((option) => option.value === value)?.label ?? value;
    case 'boolean':
      return value === 'true' ? control.true_label : control.false_label;
    case 'date_range': {
      const [from, to] = value.split('..');
      if (from && to) return `${formatDate(from)} – ${formatDate(to)}`;
      return from ? `From ${formatDate(from)}` : `Until ${formatDate(to)}`;
    }
    default:
      return value;
  }
}

const INPUT =
  'block h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-sm text-zinc-700 focus:outline-2 focus:outline-offset-0 focus:outline-[var(--admin-accent)] dark:border-white/10 dark:bg-white/10 dark:text-zinc-200';

function DateRangeForm({ value, onApply }: { value: string | undefined; onApply: (next: string | null) => void }) {
  const [initialFrom = '', initialTo = ''] = (value ?? '').split('..');
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);

  return (
    <form
      className="flex w-60 flex-col gap-3 p-2"
      onSubmit={(e) => {
        e.preventDefault();
        onApply(from || to ? `${from}..${to}` : null);
      }}
    >
      <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
        From
        <input
          type="date"
          value={from}
          max={to || undefined}
          onChange={(e) => setFrom(e.target.value)}
          className={`${INPUT} mt-1`}
        />
      </label>
      <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
        To
        <input
          type="date"
          value={to}
          min={from || undefined}
          onChange={(e) => setTo(e.target.value)}
          className={`${INPUT} mt-1`}
        />
      </label>
      <Button type="submit" variant="primary" className="w-full">
        Apply
      </Button>
    </form>
  );
}

function TextForm({
  value,
  placeholder,
  onApply,
}: {
  value: string | undefined;
  placeholder: string | null;
  onApply: (next: string | null) => void;
}) {
  const [text, setText] = useState(value ?? '');

  return (
    <form
      className="flex w-60 gap-2 p-2"
      onSubmit={(e) => {
        e.preventDefault();
        onApply(text.trim() || null);
      }}
    >
      <input
        type="text"
        autoFocus
        value={text}
        placeholder={placeholder ?? 'Contains…'}
        onChange={(e) => setText(e.target.value)}
        className={INPUT}
      />
      <Button type="submit" variant="primary">
        Apply
      </Button>
    </form>
  );
}

/** One chip per filter. A chip opens the filter's choices, and shows its value once it has one. */
export function FilterChips({
  filters,
  values,
  onChange,
}: {
  filters: FilterSchemaDto[];
  values: Record<string, string>;
  onChange: (name: string, value: string | null) => void;
}) {
  return (
    <>
      {filters.map((filter) => {
        const value = values[filter.name];
        const control = filter.control;
        const choices =
          control.kind === 'select'
            ? control.options.map((option) => ({ value: option.value, label: option.label }))
            : control.kind === 'boolean'
              ? [
                  { value: 'true', label: control.true_label },
                  { value: 'false', label: control.false_label },
                ]
              : null;

        return (
          <Dropdown
            key={filter.name}
            align="left"
            trigger={({ toggle, open }) => (
              <span className="inline-flex items-center rounded-lg bg-zinc-800/5 text-sm font-medium text-zinc-800 dark:bg-white/10 dark:text-white">
                <button
                  type="button"
                  onClick={toggle}
                  aria-haspopup="menu"
                  aria-expanded={open}
                  className={`admin-focus flex h-8 cursor-pointer items-center gap-2 rounded-lg ps-2.5 transition-colors hover:bg-zinc-800/5 dark:hover:bg-white/10 ${
                    value ? 'pe-1.5' : 'pe-3'
                  }`}
                >
                  {!value && <CirclePlus className="size-4 text-zinc-400" aria-hidden="true" />}
                  <span>{filter.label}</span>
                  {value && (
                    <>
                      <span className="h-4 w-px bg-zinc-800/15 dark:bg-white/20" aria-hidden="true" />
                      <span className="max-w-40 truncate font-normal text-zinc-600 dark:text-zinc-300">
                        {describe(filter, value)}
                      </span>
                    </>
                  )}
                </button>
                {value && (
                  <button
                    type="button"
                    onClick={() => onChange(filter.name, null)}
                    aria-label={`Clear the ${filter.label} filter`}
                    className="admin-focus me-1 flex size-6 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800/10 hover:text-zinc-800 dark:hover:bg-white/15 dark:hover:text-white"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                )}
              </span>
            )}
          >
            {(close) => {
              const apply = (next: string | null) => {
                onChange(filter.name, next);
                close();
              };

              if (control.kind === 'date_range') return <DateRangeForm value={value} onApply={apply} />;
              if (control.kind === 'text') {
                return <TextForm value={value} placeholder={control.placeholder} onApply={apply} />;
              }

              return (
                <>
                  {choices?.map((choice) => (
                    <DropdownItem
                      key={choice.value}
                      active={value === choice.value}
                      icon={
                        <Check className={`size-4 ${value === choice.value ? '' : 'invisible'}`} aria-hidden="true" />
                      }
                      onClick={() => apply(choice.value)}
                    >
                      {choice.label}
                    </DropdownItem>
                  ))}
                  {value && (
                    <>
                      <DropdownSeparator />
                      <DropdownItem onClick={() => apply(null)}>Clear filter</DropdownItem>
                    </>
                  )}
                </>
              );
            }}
          </Dropdown>
        );
      })}
    </>
  );
}
