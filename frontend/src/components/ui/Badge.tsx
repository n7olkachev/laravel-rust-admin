import React from 'react';
import type { BadgeColor } from '../../api/types';

const BADGE_CLASSES: Record<BadgeColor, string> = {
  zinc: 'text-zinc-700 bg-zinc-400/15 dark:text-zinc-200 dark:bg-zinc-400/40',
  emerald: 'text-emerald-800 bg-emerald-400/20 dark:text-emerald-200 dark:bg-emerald-400/40',
  amber: 'text-amber-800 bg-amber-400/25 dark:text-amber-200 dark:bg-amber-400/40',
  rose: 'text-rose-800 bg-rose-400/20 dark:text-rose-200 dark:bg-rose-400/40',
  sky: 'text-sky-800 bg-sky-400/20 dark:text-sky-200 dark:bg-sky-400/40',
  indigo: 'text-indigo-800 bg-indigo-400/20 dark:text-indigo-200 dark:bg-indigo-400/40',
  violet: 'text-violet-800 bg-violet-400/20 dark:text-violet-200 dark:bg-violet-400/40',
};

const DOT_CLASSES: Record<BadgeColor, string> = {
  zinc: 'bg-zinc-400 dark:bg-zinc-300',
  emerald: 'bg-emerald-500 dark:bg-emerald-300',
  amber: 'bg-amber-500 dark:bg-amber-300',
  rose: 'bg-rose-500 dark:bg-rose-300',
  sky: 'bg-sky-500 dark:bg-sky-300',
  indigo: 'bg-indigo-500 dark:bg-indigo-300',
  violet: 'bg-violet-500 dark:bg-violet-300',
};

/** The color of a badge's dot, for a dot that stands by itself. */
export function badgeDotClass(color: BadgeColor): string {
  return DOT_CLASSES[color];
}

/** The background and text color of a badge, for a badge of another shape. */
export function badgeColorClass(color: BadgeColor): string {
  return BADGE_CLASSES[color];
}

export function Badge({
  children,
  color = 'zinc',
  dot = false,
  size = 'sm',
  className = '',
}: {
  children: React.ReactNode;
  color?: BadgeColor;
  /** A small colored dot before the label, for statuses. */
  dot?: boolean;
  size?: 'xs' | 'sm';
  className?: string;
}) {
  const sizeClass = size === 'xs' ? 'px-1.5 py-0.5 text-[11px] leading-4' : 'px-2 py-0.5 text-xs leading-5';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap ${sizeClass} ${BADGE_CLASSES[color]} ${className}`}
    >
      {dot && <span className={`size-1.5 shrink-0 rounded-full ${DOT_CLASSES[color]}`} aria-hidden="true" />}
      {children}
    </span>
  );
}
