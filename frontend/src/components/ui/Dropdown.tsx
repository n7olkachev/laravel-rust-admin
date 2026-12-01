import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface Position {
  top: number;
  left: number;
}

/**
 * A menu anchored to its trigger.
 *
 * The menu renders in a portal with fixed positioning, so a scrolling or clipping ancestor (such
 * as the horizontally scrollable table) never cuts it off. It opens below the trigger and flips
 * above it when there isn't room.
 */
export function Dropdown({
  trigger,
  children,
  align = 'right',
  widthClass = 'min-w-[180px]',
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  align?: 'left' | 'right';
  widthClass?: string;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<Position | null>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpen(false), []);

  const place = useCallback(() => {
    const anchor = anchorRef.current;
    const menu = menuRef.current;
    if (!anchor || !menu) return;

    const gap = 6;
    const margin = 8;
    const rect = anchor.getBoundingClientRect();
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;

    let left = align === 'right' ? rect.right - width : rect.left;
    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));

    const below = rect.bottom + gap;
    const fitsBelow = below + height <= window.innerHeight - margin;
    const above = rect.top - gap - height;
    const top = fitsBelow || above < margin ? below : above;

    setPosition({ top, left });
  }, [align]);

  useLayoutEffect(() => {
    if (open) {
      place();
    } else {
      setPosition(null);
    }
  }, [open, place]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    // A scroll inside the menu itself (a long option list) must not close it.
    const onScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onResize = () => setOpen(false);

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  return (
    <div ref={anchorRef} className="relative inline-block text-left">
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: 'fixed',
              top: position?.top ?? 0,
              left: position?.left ?? 0,
              // Measured on the first layout pass, then shown in place.
              visibility: position ? 'visible' : 'hidden',
            }}
            className={`admin-menu z-[60] max-h-[70vh] overflow-y-auto rounded-xl border p-1 shadow-lg ${widthClass} ${
              position ? 'animate-pop-in' : ''
            }`}
          >
            {children(close)}
          </div>,
          document.body,
        )}
    </div>
  );
}

export function DropdownItem({
  onClick,
  icon,
  destructive = false,
  active = false,
  disabled = false,
  children,
}: {
  onClick: () => void;
  icon?: React.ReactNode;
  destructive?: boolean;
  active?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        destructive
          ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-400/10'
          : active
            ? 'bg-zinc-800/5 font-medium text-zinc-900 dark:bg-white/10 dark:text-white'
            : 'text-zinc-700 hover:bg-zinc-800/5 hover:text-zinc-900 dark:text-zinc-200 dark:hover:bg-white/10 dark:hover:text-white'
      }`}
    >
      {icon && <span className="shrink-0 opacity-70">{icon}</span>}
      <span className="flex-1 truncate">{children}</span>
    </button>
  );
}

export function DropdownSeparator() {
  return <div className="-mx-1 my-1 h-px bg-zinc-800/10 dark:bg-white/10" />;
}

export function DropdownLabel({ children }: { children: React.ReactNode }) {
  return <div className="px-2.5 pt-1.5 pb-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">{children}</div>;
}
