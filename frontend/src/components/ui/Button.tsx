import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'outline' | 'filled' | 'ghost' | 'subtle' | 'danger';
export type ButtonSize = 'xs' | 'sm' | 'md';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--admin-accent)] text-[var(--admin-accent-fg)] hover:bg-[var(--admin-accent-hover)] border border-black/10 dark:border-transparent shadow-[inset_0_1px_rgb(255_255_255/0.2)]',
  outline:
    'bg-white text-zinc-800 border border-zinc-200 border-b-zinc-300/80 hover:bg-zinc-50 shadow-xs dark:bg-zinc-700 dark:text-white dark:border-zinc-600 dark:hover:bg-zinc-600/75 dark:shadow-none',
  filled:
    'bg-zinc-800/5 text-zinc-800 border border-transparent hover:bg-zinc-800/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/20',
  ghost:
    'bg-transparent text-zinc-800 border border-transparent hover:bg-zinc-800/5 dark:text-white dark:hover:bg-white/15',
  subtle:
    'bg-transparent text-zinc-400 border border-transparent hover:bg-zinc-800/5 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/15 dark:hover:text-white',
  danger:
    'bg-red-500 text-white border border-black/10 hover:bg-red-600 dark:border-transparent dark:bg-red-600 dark:hover:bg-red-500 shadow-[inset_0_1px_rgb(255_255_255/0.15)]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'h-6 px-2 text-xs gap-1 rounded-md',
  sm: 'h-8 px-3 text-sm gap-1.5 rounded-md',
  md: 'h-10 px-4 text-sm gap-2 rounded-lg',
};

const SQUARE_CLASSES: Record<ButtonSize, string> = {
  xs: 'w-6 !px-0',
  sm: 'w-8 !px-0',
  md: 'w-10 !px-0',
};

const BASE =
  'admin-focus relative inline-flex shrink-0 cursor-pointer items-center justify-center font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-60';

/** A button's classes, for a link that should look like a button. */
export function buttonClass(variant: ButtonVariant = 'outline', size: ButtonSize = 'sm'): string {
  return `${BASE} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]}`;
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Show a spinner and ignore clicks while an action runs. */
  loading?: boolean;
  /** A square button that holds only an icon. Give it an `aria-label`. */
  square?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'outline',
    size = 'sm',
    loading = false,
    square = false,
    disabled,
    className = '',
    children,
    type = 'button',
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${buttonClass(variant, size)} ${square ? SQUARE_CLASSES[size] : ''} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {/* A square button has room for one thing, so the spinner takes the icon's place. */}
      {loading && square ? null : children}
    </button>
  );
});
