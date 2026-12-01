import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  House,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react';
import type { AdminUserDto, PanelSchemaResponse, ResourceSchemaDto } from '../../api/types';
import type { Appearance } from '../../hooks/useTheme';
import { Link, useRouter } from '../../router';
import { badgeColorClass } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Dropdown, DropdownItem, DropdownLabel, DropdownSeparator } from '../ui/Dropdown';
import { AdminIcon } from '../ui/Icon';

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/** Logging out changes the session, so it's a `POST` with the CSRF token, not a link. */
function signOut(url: string) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = url;

  const token = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content;
  if (token) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = '_token';
    input.value = token;
    form.appendChild(input);
  }

  document.body.appendChild(form);
  form.submit();
}

const NAV_ITEM =
  'admin-focus group my-px flex h-8 w-full items-center gap-3 rounded-lg border px-3 text-start text-sm font-medium transition-colors';
const NAV_ITEM_CURRENT =
  'border-zinc-200 bg-white text-zinc-800 shadow-xs dark:border-transparent dark:bg-white/[0.07] dark:text-white dark:shadow-none';
const NAV_ITEM_IDLE =
  'border-transparent text-zinc-500 hover:bg-zinc-800/5 hover:text-zinc-800 dark:text-white/80 dark:hover:bg-white/[0.07] dark:hover:text-white';

const APPEARANCES: Array<{ id: Appearance; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
];

function Avatar({ user, className = 'size-8' }: { user: AdminUserDto; className?: string }) {
  if (user.avatar_url) {
    return <img src={user.avatar_url} alt="" className={`${className} shrink-0 rounded-lg object-cover`} />;
  }
  return (
    <span
      aria-hidden="true"
      className={`${className} flex shrink-0 items-center justify-center rounded-lg bg-zinc-200 text-xs font-medium text-zinc-800 dark:bg-zinc-600 dark:text-white`}
    >
      {initialsOf(user.name)}
    </span>
  );
}

export function AdminShell({
  panel,
  appearance,
  setAppearance,
  onOpenCommandPalette,
  children,
}: {
  panel: PanelSchemaResponse;
  appearance: Appearance;
  setAppearance: (next: Appearance) => void;
  onOpenCommandPalette: () => void;
  children: React.ReactNode;
}) {
  const { route } = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const { ungrouped, groups } = useMemo(() => {
    const loose: ResourceSchemaDto[] = [];
    const byGroup = new Map<string, ResourceSchemaDto[]>();
    for (const resource of panel.resources) {
      if (!resource.navigation_group) {
        loose.push(resource);
        continue;
      }
      const list = byGroup.get(resource.navigation_group) ?? [];
      list.push(resource);
      byGroup.set(resource.navigation_group, list);
    }
    return { ungrouped: loose, groups: Array.from(byGroup.entries()) };
  }, [panel.resources]);

  const currentSlug = 'slug' in route ? route.slug : null;
  const closeMobile = () => setMobileOpen(false);

  const resourceLink = (resource: ResourceSchemaDto) => {
    const current = currentSlug === resource.slug;
    return (
      <Link
        key={resource.slug}
        to={`/resources/${resource.slug}`}
        onClick={closeMobile}
        aria-current={current ? 'page' : undefined}
        className={`${NAV_ITEM} ${current ? NAV_ITEM_CURRENT : NAV_ITEM_IDLE}`}
      >
        <AdminIcon name={resource.icon} className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate">{resource.plural_label}</span>
        {resource.navigation_badge && (
          <span
            className={`rounded-sm px-1 py-0.5 text-xs leading-none font-medium tabular-nums ${
              resource.navigation_badge.color === 'zinc'
                ? 'bg-zinc-400/15 text-zinc-700 dark:bg-white/10 dark:text-zinc-200'
                : badgeColorClass(resource.navigation_badge.color)
            }`}
          >
            {resource.navigation_badge.label}
          </span>
        )}
      </Link>
    );
  };

  const appearanceItems = (close: () => void) => (
    <>
      <DropdownLabel>Appearance</DropdownLabel>
      {APPEARANCES.map(({ id, label, icon: Icon }) => (
        <DropdownItem
          key={id}
          icon={<Icon className="size-4" />}
          onClick={() => {
            setAppearance(id);
            close();
          }}
        >
          <span className="flex items-center justify-between gap-2">
            {label}
            {appearance === id && <Check className="size-4" aria-label="Selected" />}
          </span>
        </DropdownItem>
      ))}
    </>
  );

  const sidebar = (
    <div className="flex h-full flex-col gap-4 p-4">
      <div className="flex h-10 items-center justify-between gap-2 px-2">
        <Link to="/" onClick={closeMobile} className="admin-focus flex min-w-0 items-center gap-2 rounded-md">
          <span
            aria-hidden="true"
            className="flex size-6 shrink-0 items-center justify-center rounded-md bg-[var(--admin-accent)] text-xs font-semibold text-[var(--admin-accent-fg)]"
          >
            {initialsOf(panel.brand)}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm leading-tight font-medium text-zinc-800 dark:text-white">
              {panel.brand}
            </span>
            {panel.subtitle && (
              <span className="block truncate text-xs leading-tight text-zinc-500 dark:text-white/60">
                {panel.subtitle}
              </span>
            )}
          </span>
        </Link>
        <Button
          variant="subtle"
          size="sm"
          square
          onClick={closeMobile}
          aria-label="Close navigation"
          className="lg:hidden"
        >
          <X className="size-4" />
        </Button>
      </div>

      <button
        type="button"
        onClick={() => {
          closeMobile();
          onOpenCommandPalette();
        }}
        className="admin-focus flex h-10 w-full cursor-pointer items-center gap-2 rounded-lg bg-zinc-800/5 px-3 text-sm text-zinc-400 transition-colors hover:bg-zinc-800/10 dark:bg-white/10 dark:hover:bg-white/15"
      >
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="flex-1 text-start">Search…</span>
        <kbd className="font-sans text-xs text-zinc-400">⌘K</kbd>
      </button>

      <nav aria-label="Main" className="-mx-1 flex-1 overflow-y-auto px-1">
        <Link
          to="/"
          onClick={closeMobile}
          aria-current={route.kind === 'dashboard' ? 'page' : undefined}
          className={`${NAV_ITEM} ${route.kind === 'dashboard' ? NAV_ITEM_CURRENT : NAV_ITEM_IDLE}`}
        >
          <House className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="flex-1">Dashboard</span>
        </Link>
        {ungrouped.map(resourceLink)}

        {groups.map(([name, resources]) => {
          const isCollapsed = Boolean(collapsed[name]);
          return (
            <div key={name} className="mt-4">
              <button
                type="button"
                aria-expanded={!isCollapsed}
                onClick={() => setCollapsed((current) => ({ ...current, [name]: !current[name] }))}
                className="admin-focus group flex h-8 w-full cursor-pointer items-center gap-1 rounded-lg px-3 text-start text-sm font-medium text-zinc-500 hover:text-zinc-800 dark:text-white/80 dark:hover:text-white"
              >
                {isCollapsed ? (
                  <ChevronRight className="-ms-1 size-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="-ms-1 size-3.5 shrink-0" aria-hidden="true" />
                )}
                {name}
              </button>
              {!isCollapsed && (
                <div className="relative ms-[1.125rem] border-s border-zinc-200 ps-2.5 dark:border-white/20">
                  {resources.map(resourceLink)}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {panel.user ? (
        <Dropdown
          align="left"
          widthClass="w-56"
          trigger={({ toggle, open }) => (
            <button
              type="button"
              onClick={toggle}
              aria-haspopup="menu"
              aria-expanded={open}
              className="admin-focus flex w-full cursor-pointer items-center gap-2 rounded-lg p-1 text-start transition-colors hover:bg-zinc-800/5 dark:hover:bg-white/10"
            >
              <Avatar user={panel.user!} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-500 dark:text-white/80">
                {panel.user!.name}
              </span>
              <ChevronsUpDown className="me-1 size-4 shrink-0 text-zinc-400" aria-hidden="true" />
            </button>
          )}
        >
          {(close) => (
            <>
              <div className="flex items-center gap-2 px-2 py-1.5">
                <Avatar user={panel.user!} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-zinc-800 dark:text-white">{panel.user!.name}</div>
                  {(panel.user!.email ?? panel.user!.role) && (
                    <div className="truncate text-xs text-zinc-500 dark:text-white/60">
                      {panel.user!.email ?? panel.user!.role}
                    </div>
                  )}
                </div>
              </div>
              <DropdownSeparator />
              {appearanceItems(close)}
              {panel.logout_url && (
                <>
                  <DropdownSeparator />
                  <DropdownItem
                    icon={<LogOut className="size-4" />}
                    onClick={() => {
                      close();
                      signOut(panel.logout_url!);
                    }}
                  >
                    Log out
                  </DropdownItem>
                </>
              )}
            </>
          )}
        </Dropdown>
      ) : (
        <Dropdown
          align="left"
          widthClass="w-48"
          trigger={({ toggle, open }) => (
            <button
              type="button"
              onClick={toggle}
              aria-haspopup="menu"
              aria-expanded={open}
              className={`${NAV_ITEM} ${NAV_ITEM_IDLE} cursor-pointer`}
            >
              {appearance === 'dark' ? (
                <Moon className="size-4 shrink-0" aria-hidden="true" />
              ) : appearance === 'light' ? (
                <Sun className="size-4 shrink-0" aria-hidden="true" />
              ) : (
                <Monitor className="size-4 shrink-0" aria-hidden="true" />
              )}
              <span className="flex-1">Appearance</span>
            </button>
          )}
        >
          {appearanceItems}
        </Dropdown>
      )}
    </div>
  );

  return (
    <div className="admin-canvas min-h-screen lg:flex">
      <aside className="admin-sidebar hidden w-64 shrink-0 border-e lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebar}
      </aside>

      {mobileOpen && (
        <div
          className="admin-backdrop animate-fade-in fixed inset-0 z-40 lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeMobile();
          }}
        >
          <aside className="admin-sidebar h-full w-72 max-w-[85vw] border-e shadow-lg">{sidebar}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="admin-sidebar sticky top-0 z-30 flex h-14 items-center gap-2 border-b px-4 lg:hidden">
          <Button variant="subtle" size="md" square onClick={() => setMobileOpen(true)} aria-label="Open navigation">
            <Menu className="size-5" />
          </Button>
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-800 dark:text-white">
            {panel.brand}
          </span>
          <Button variant="subtle" size="md" square onClick={onOpenCommandPalette} aria-label="Search">
            <Search className="size-5" />
          </Button>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
