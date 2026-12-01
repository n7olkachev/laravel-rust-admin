import { Check, Minus } from 'lucide-react';

export function Checkbox({
  checked,
  indeterminate = false,
  onChange,
  ariaLabel,
  disabled = false,
}: {
  checked: boolean;
  /** Some, but not all, of the rows this checkbox stands for are selected. */
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}) {
  const active = checked || indeterminate;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? 'mixed' : checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={`admin-focus inline-flex size-[1.125rem] shrink-0 cursor-pointer items-center justify-center rounded-[0.3rem] border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        active
          ? 'border-transparent bg-[var(--admin-accent)] text-[var(--admin-accent-fg)]'
          : 'border-zinc-300 bg-white shadow-xs hover:border-zinc-400 dark:border-white/10 dark:bg-white/10 dark:shadow-none dark:hover:border-white/30'
      }`}
    >
      {indeterminate ? (
        <Minus className="size-3" strokeWidth={3} aria-hidden="true" />
      ) : checked ? (
        <Check className="size-3" strokeWidth={3} aria-hidden="true" />
      ) : null}
    </button>
  );
}
