import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, House, Loader2, Monitor, Moon, Plus, Search, Sun } from 'lucide-react';
import type { AdminClient } from '../../api/client';
import type { GlobalSearchGroupDto, PanelSchemaResponse } from '../../api/types';
import type { Appearance } from '../../hooks/useTheme';
import { useRouter } from '../../router';
import { AdminIcon } from '../ui/Icon';

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  hint?: string | null;
  icon: React.ReactNode;
  run: () => void;
}

/** How long to wait after a keystroke before asking the server to search. */
const SEARCH_DELAY_MS = 180;

export function CommandPalette({
  open,
  onClose,
  panel,
  client,
  appearance,
  setAppearance,
}: {
  open: boolean;
  onClose: () => void;
  panel: PanelSchemaResponse;
  client: AdminClient;
  appearance: Appearance;
  setAppearance: (next: Appearance) => void;
}) {
  const { navigate } = useRouter();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const [hits, setHits] = useState<GlobalSearchGroupDto[]>([]);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelected(0);
    setHits([]);
    const previous = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    return () => previous?.focus?.();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const text = query.trim();
    if (text.length < 2) {
      setHits([]);
      setSearching(false);
      return;
    }

    // A response for an earlier query must not replace the results of a later one.
    let stale = false;
    setSearching(true);
    const timer = window.setTimeout(() => {
      client
        .globalSearch(text)
        .then((response) => {
          if (!stale) setHits(response.groups);
        })
        .catch(() => {
          if (!stale) setHits([]);
        })
        .finally(() => {
          if (!stale) setSearching(false);
        });
    }, SEARCH_DELAY_MS);

    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [open, query, client]);

  const items = useMemo<PaletteItem[]>(() => {
    const text = query.trim().toLowerCase();
    const matches = (...words: string[]) => !text || words.some((word) => word.toLowerCase().includes(text));
    const go = (path: string) => () => {
      onClose();
      navigate(path);
    };
    const out: PaletteItem[] = [];

    for (const group of hits) {
      for (const hit of group.hits) {
        out.push({
          id: `record:${group.resource_slug}:${hit.key}`,
          group: group.resource_label,
          label: hit.title,
          hint: hit.subtitle,
          icon: <AdminIcon name={group.icon} className="size-4" />,
          run: go(`/resources/${group.resource_slug}/${encodeURIComponent(hit.key)}`),
        });
      }
    }

    if (matches('Dashboard', 'home')) {
      out.push({
        id: 'go:dashboard',
        group: 'Go to',
        label: 'Dashboard',
        icon: <House className="size-4" />,
        run: go('/'),
      });
    }
    for (const resource of panel.resources) {
      if (matches(resource.plural_label, resource.label, resource.slug)) {
        out.push({
          id: `go:${resource.slug}`,
          group: 'Go to',
          label: resource.plural_label,
          hint: resource.navigation_group,
          icon: <AdminIcon name={resource.icon} className="size-4" />,
          run: go(`/resources/${resource.slug}`),
        });
      }
    }
    for (const resource of panel.resources) {
      if (resource.permissions.create && matches(`New ${resource.label}`, `Create ${resource.label}`)) {
        out.push({
          id: `new:${resource.slug}`,
          group: 'Create',
          label: `New ${resource.label.toLowerCase()}`,
          icon: <Plus className="size-4" />,
          run: go(`/resources/${resource.slug}/create`),
        });
      }
    }

    const themes: Array<[Appearance, string, React.ReactNode]> = [
      ['light', 'Light', <Sun className="size-4" />],
      ['dark', 'Dark', <Moon className="size-4" />],
      ['system', 'System', <Monitor className="size-4" />],
    ];
    for (const [id, label, icon] of themes) {
      if (id !== appearance && matches(`${label} appearance`, 'theme', 'mode')) {
        out.push({
          id: `theme:${id}`,
          group: 'Appearance',
          label: `Use ${label.toLowerCase()} appearance`,
          icon,
          run: () => {
            setAppearance(id);
            onClose();
          },
        });
      }
    }

    return out;
  }, [query, hits, panel.resources, appearance, navigate, onClose, setAppearance]);

  // Keep the highlighted row valid as results change, and visible as it moves.
  useEffect(() => {
    setSelected((index) => Math.min(index, Math.max(items.length - 1, 0)));
  }, [items.length]);

  useEffect(() => {
    listRef.current?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  if (!open) return null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelected((index) => (items.length === 0 ? 0 : (index + 1) % items.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelected((index) => (items.length === 0 ? 0 : (index - 1 + items.length) % items.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      items[selected]?.run();
    }
  };

  const grouped: Array<{ name: string; entries: Array<{ item: PaletteItem; index: number }> }> = [];
  items.forEach((item, index) => {
    const last = grouped[grouped.length - 1];
    if (last && last.name === item.group) {
      last.entries.push({ item, index });
    } else {
      grouped.push({ name: item.group, entries: [{ item, index }] });
    }
  });

  const waiting = searching && query.trim().length >= 2;

  return (
    <div
      className="admin-backdrop animate-fade-in fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search"
        onKeyDown={onKeyDown}
        className="admin-dialog animate-pop-in w-full max-w-xl overflow-hidden rounded-xl shadow-lg"
      >
        <div className="admin-divider flex h-12 items-center gap-3 border-b px-4">
          {waiting ? (
            <Loader2 className="size-4 shrink-0 animate-spin text-zinc-400" aria-hidden="true" />
          ) : (
            <Search className="size-4 shrink-0 text-zinc-400" aria-hidden="true" />
          )}
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="admin-command-list"
            aria-activedescendant={items[selected] ? `admin-command-${selected}` : undefined}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected(0);
            }}
            placeholder="Search records, pages, and actions…"
            className="h-full flex-1 bg-transparent text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-none dark:text-white"
          />
        </div>

        <div ref={listRef} id="admin-command-list" role="listbox" className="max-h-[50vh] overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <div className="admin-muted px-3 py-8 text-center text-sm">
              {waiting ? 'Searching…' : `Nothing matches “${query.trim()}”.`}
            </div>
          ) : (
            grouped.map(({ name, entries }) => (
              <div key={`${name}:${entries[0].index}`} role="group" aria-label={name}>
                <div className="px-2.5 pt-2 pb-1 text-xs font-medium text-zinc-400">{name}</div>
                {entries.map(({ item, index }) => {
                  const active = index === selected;
                  return (
                    <button
                      key={item.id}
                      id={`admin-command-${index}`}
                      type="button"
                      role="option"
                      aria-selected={active}
                      data-selected={active}
                      onMouseMove={() => setSelected(index)}
                      onClick={item.run}
                      className={`flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-start text-sm ${
                        active
                          ? 'bg-zinc-800/5 text-zinc-800 dark:bg-white/10 dark:text-white'
                          : 'text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      <span className="shrink-0 text-zinc-400" aria-hidden="true">
                        {item.icon}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium">{item.label}</span>
                      {item.hint && <span className="max-w-[45%] truncate text-xs text-zinc-400">{item.hint}</span>}
                      {active && <CornerDownLeft className="size-3.5 shrink-0 text-zinc-400" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
