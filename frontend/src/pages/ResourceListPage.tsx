import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronsUpDown,
  Download,
  Ellipsis,
  Eye,
  Pencil,
  Plus,
  Search,
  SearchX,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import type { AdminClient } from '../api/client';
import type {
  ActionResponse,
  ActionSchemaDto,
  ColumnSchemaDto,
  RecordEnvelopeDto,
  ResourceListResponse,
  ResourceSchemaDto,
} from '../api/types';
import { ActionModal } from '../components/resource/ActionModal';
import { CellValue } from '../components/resource/CellValue';
import { FilterChips } from '../components/resource/FilterChips';
import {
  defaultListState,
  isNarrowed,
  perPageOptions,
  readListState,
  toListParams,
  writeListState,
  type ListState,
} from '../components/resource/listState';
import { Pagination } from '../components/resource/Pagination';
import { RecordDrawer } from '../components/resource/RecordDrawer';
import { badgeDotClass } from '../components/ui/Badge';
import { Button, buttonClass } from '../components/ui/Button';
import { Checkbox } from '../components/ui/Checkbox';
import { Dropdown, DropdownItem, DropdownLabel, DropdownSeparator } from '../components/ui/Dropdown';
import { AdminIcon } from '../components/ui/Icon';
import { Skeleton } from '../components/ui/Skeleton';
import { actionsFor, errorMessage } from '../format';
import { usePanelRefresh } from '../hooks/usePanelRefresh';
import { useToast } from '../hooks/useToast';
import { Link, useRouter } from '../router';

/** How long to wait after a keystroke before searching. */
const SEARCH_DELAY_MS = 250;

/** An action waiting for the user to confirm it, or to fill in its fields. */
interface PendingAction {
  action: ActionSchemaDto;
  /** What it will run on, such as `“Hello world”` or `3 posts`. */
  summary: string;
  run: (data: Record<string, unknown>) => Promise<ActionResponse>;
}

const ALIGN = { left: 'text-start', center: 'text-center', right: 'text-end' } as const;
const JUSTIFY = { left: 'justify-start', center: 'justify-center', right: 'justify-end' } as const;

function hiddenColumnsKey(slug: string): string {
  return `laravel-admin.columns.${slug}`;
}

function initiallyHidden(resource: ResourceSchemaDto): Set<string> {
  try {
    const saved = localStorage.getItem(hiddenColumnsKey(resource.slug));
    if (saved) return new Set(JSON.parse(saved) as string[]);
  } catch {
    // Fall through to the resource's defaults.
  }
  return new Set(resource.columns.filter((column) => column.hidden_by_default).map((column) => column.name));
}

export function ResourceListPage({ client, resource }: { client: AdminClient; resource: ResourceSchemaDto }) {
  const { navigate } = useRouter();
  const { notify } = useToast();
  const refreshPanel = usePanelRefresh();
  const noun = resource.plural_label.toLowerCase();

  const [state, setState] = useState<ListState>(() => readListState(resource, window.location.search));
  const [searchText, setSearchText] = useState(state.search);
  const [data, setData] = useState<ResourceListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [hidden, setHidden] = useState<Set<string>>(() => initiallyHidden(resource));
  const [viewing, setViewing] = useState<RecordEnvelopeDto | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);

  /** Changes what the table shows. Anything but a page change goes back to the first page. */
  const update = useCallback((change: Partial<ListState>) => {
    setState((current) => ({ ...current, page: 1, ...change }));
  }, []);

  // The state lives in the URL, so a reload, a bookmark, or the Back button returns to it.
  useEffect(() => {
    const url = `${window.location.pathname}${writeListState(resource, state)}`;
    window.history.replaceState(window.history.state, '', url);
  }, [resource, state]);

  useEffect(() => {
    if (searchText.trim() === state.search) return;
    const timer = window.setTimeout(() => update({ search: searchText.trim() }), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [searchText, state.search, update]);

  useEffect(() => {
    // A slow response for an earlier state must not replace the rows of a later one.
    let stale = false;
    setLoading(true);

    client
      .listRecords(resource.slug, toListParams(state))
      .then((response) => {
        if (stale) return;
        setData(response);
        setFailure(null);
        // Rows that left the page can't stay selected: the user can no longer see them.
        const visible = new Set(response.data.map((record) => record.key));
        setSelected((current) => new Set(Array.from(current).filter((key) => visible.has(key))));
        // The server clamps a page past the end, such as after deleting the last page's rows.
        if (response.meta.current_page !== state.page) {
          setState((current) => ({ ...current, page: response.meta.current_page }));
        }
      })
      .catch((error: unknown) => {
        if (!stale) setFailure(errorMessage(error));
      })
      .finally(() => {
        if (!stale) setLoading(false);
      });

    return () => {
      stale = true;
    };
  }, [client, resource.slug, state, reloads]);

  const reload = useCallback(() => setReloads((count) => count + 1), []);

  const columns = useMemo(
    () => resource.columns.filter((column) => !column.toggleable || !hidden.has(column.name)),
    [resource.columns, hidden],
  );
  const toggleable = resource.columns.filter((column) => column.toggleable);

  const toggleColumn = (name: string) => {
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      try {
        localStorage.setItem(hiddenColumnsKey(resource.slug), JSON.stringify(Array.from(next)));
      } catch {
        // The choice still applies until the page reloads.
      }
      return next;
    });
  };

  const rows = data?.data ?? [];
  const selectedRows = rows.filter((record) => selected.has(record.key));
  const allSelected = rows.length > 0 && selectedRows.length === rows.length;
  const selectable = resource.bulk_actions.length > 0 || resource.permissions.delete;

  const execute = async (run: PendingAction['run'], data: Record<string, unknown>) => {
    setBusy(true);
    try {
      const result = await run(data);
      notify(result.message, 'success');
      setPending(null);
      setViewing(null);
      setSelected(new Set());
      refreshPanel();
      if (result.redirect_to) navigate(result.redirect_to);
      else if (result.refresh) reload();
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  /** Runs an action, asking first when it has a confirmation or fields to fill in. */
  const start = (next: PendingAction) => {
    if (next.action.confirmation || next.action.fields.length > 0) setPending(next);
    else void execute(next.run, {});
  };

  const nameOf = (record: RecordEnvelopeDto) =>
    record.title ? `“${record.title}”` : `${resource.label} ${record.key}`;
  const countOf = (count: number) => `${count.toLocaleString()} ${count === 1 ? resource.label.toLowerCase() : noun}`;

  const runRowAction = (action: ActionSchemaDto, record: RecordEnvelopeDto) =>
    start({
      action,
      summary: nameOf(record),
      run: (data) => client.runRowAction(resource.slug, record.key, action.name, { data }),
    });

  const deleteRecord = (record: RecordEnvelopeDto) =>
    start({
      action: {
        name: 'delete',
        label: 'Delete',
        icon: 'trash',
        destructive: true,
        fields: [],
        confirmation: {
          title: `Delete ${resource.label.toLowerCase()}?`,
          description: `${nameOf(record)} will be permanently deleted. This can't be undone.`,
          confirm_label: 'Delete',
        },
      },
      summary: nameOf(record),
      run: () => client.deleteRecord(resource.slug, record.key),
    });

  const runBulkAction = (action: ActionSchemaDto) => {
    const ids = selectedRows.map((record) => record.key);
    start({
      action,
      summary: countOf(ids.length),
      run: (data) => client.runBulkAction(resource.slug, action.name, { ids, data }),
    });
  };

  const deleteSelected = () => {
    const ids = selectedRows.map((record) => record.key);
    start({
      action: {
        name: 'delete',
        label: 'Delete',
        icon: 'trash',
        destructive: true,
        fields: [],
        confirmation: {
          title: `Delete ${countOf(ids.length)}?`,
          description: `They will be permanently deleted. This can't be undone.`,
          confirm_label: 'Delete',
        },
      },
      summary: countOf(ids.length),
      run: () => client.runBulkAction(resource.slug, 'delete', { ids, data: {} }),
    });
  };

  const clearNarrowing = () => {
    setSearchText('');
    update({ search: '', filters: {} });
  };

  const sortBy = (column: ColumnSchemaDto) => {
    if (state.sort !== column.name) update({ sort: column.name, dir: 'asc' });
    else if (state.dir === 'asc') update({ dir: 'desc' });
    else {
      // The third click returns to the resource's own order.
      const defaults = defaultListState(resource);
      update({ sort: defaults.sort, dir: defaults.dir });
    }
  };

  const hasToolbar = resource.searchable || resource.filters.length > 0 || toggleable.length > 0;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-medium text-zinc-800 dark:text-white">{resource.plural_label}</h1>
        <div className="flex items-center gap-2">
          {resource.exportable && (
            <a
              href={client.exportCsvUrl(resource.slug, toListParams(state))}
              download
              className={buttonClass('outline', 'sm')}
            >
              <Download className="size-4" aria-hidden="true" />
              Export
            </a>
          )}
          {resource.permissions.create && (
            <Link to={`/resources/${resource.slug}/create`} className={buttonClass('primary', 'sm')}>
              <Plus className="size-4" aria-hidden="true" />
              New {resource.label.toLowerCase()}
            </Link>
          )}
        </div>
      </div>

      {resource.tabs.length > 0 && (
        <div
          role="tablist"
          aria-label={`${resource.plural_label} views`}
          className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]"
        >
          {resource.tabs.map((tab) => {
            const current = state.tab === tab.key;
            const count = data?.tab_counts[tab.key];
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={current}
                onClick={() => update({ tab: tab.key })}
                className={`admin-focus cursor-pointer rounded-lg border px-4 py-3 text-start transition-colors ${
                  current
                    ? 'border-zinc-800 bg-zinc-800/5 dark:border-white dark:bg-white/20'
                    : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-white/10 dark:bg-white/10 dark:hover:border-white/20'
                }`}
              >
                <span
                  className={`flex items-center gap-1.5 text-sm ${current ? 'text-zinc-800 dark:text-white' : 'admin-muted'}`}
                >
                  {tab.badge_color && (
                    <span
                      className={`size-1.5 shrink-0 rounded-full ${badgeDotClass(tab.badge_color)}`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate">{tab.label}</span>
                </span>
                <span className="mt-1 block text-2xl font-medium text-zinc-800 tabular-nums dark:text-white">
                  {count === undefined ? <Skeleton className="my-1 h-6 w-10" /> : count.toLocaleString()}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {hasToolbar && (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {resource.searchable && (
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={`Search ${noun}…`}
                aria-label={`Search ${noun}`}
                className="block h-8 w-full appearance-none rounded-lg border border-zinc-200 border-b-zinc-300/80 bg-white ps-8 pe-8 text-sm text-zinc-700 shadow-xs placeholder:text-zinc-400 focus:outline-2 focus:outline-offset-0 focus:outline-[var(--admin-accent)] dark:border-white/10 dark:bg-white/10 dark:text-zinc-200 dark:shadow-none [&::-webkit-search-cancel-button]:hidden"
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchText('');
                    update({ search: '' });
                  }}
                  aria-label="Clear search"
                  className="admin-focus absolute end-1 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:text-zinc-800 dark:hover:text-white"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          <FilterChips
            filters={resource.filters}
            values={state.filters}
            onChange={(name, value) => {
              const filters = { ...state.filters };
              if (value) filters[name] = value;
              else delete filters[name];
              update({ filters });
            }}
          />

          {toggleable.length > 0 && (
            <div className="ms-auto">
              <Dropdown
                trigger={({ toggle, open }) => (
                  <Button variant="outline" onClick={toggle} aria-haspopup="menu" aria-expanded={open}>
                    <Settings2 className="size-4" aria-hidden="true" />
                    Columns
                  </Button>
                )}
              >
                {() => (
                  <>
                    <DropdownLabel>Show columns</DropdownLabel>
                    {toggleable.map((column) => {
                      const shown = !hidden.has(column.name);
                      return (
                        <DropdownItem
                          key={column.name}
                          // The table always keeps one column.
                          disabled={shown && columns.length === 1}
                          icon={<Check className={`size-4 ${shown ? '' : 'invisible'}`} aria-hidden="true" />}
                          onClick={() => toggleColumn(column.name)}
                        >
                          {column.label}
                        </DropdownItem>
                      );
                    })}
                  </>
                )}
              </Dropdown>
            </div>
          )}
        </div>
      )}

      <div className={`${hasToolbar ? 'mt-4' : 'mt-6'}`}>
        {failure && !data ? (
          <div className="admin-card flex flex-col items-center gap-3 px-6 py-12 text-center">
            <p className="text-sm font-medium text-zinc-800 dark:text-white">Couldn’t load {noun}</p>
            <p className="admin-muted max-w-md text-sm">{failure}</p>
            <Button onClick={reload}>Try again</Button>
          </div>
        ) : (
          <>
            {failure && (
              <div
                role="alert"
                className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-200"
              >
                <span>Couldn’t refresh: {failure}</span>
                <Button variant="ghost" size="xs" onClick={reload}>
                  Try again
                </Button>
              </div>
            )}

            <div className="-mx-2 overflow-x-auto" aria-busy={loading}>
              <table className="w-full min-w-max border-separate border-spacing-0 text-sm lg:min-w-full">
                <thead>
                  <tr>
                    {selectable && (
                      <th scope="col" className="admin-divider w-px border-b py-3 ps-2 pe-3">
                        <Checkbox
                          checked={allSelected}
                          indeterminate={selectedRows.length > 0 && !allSelected}
                          disabled={rows.length === 0}
                          onChange={(checked) =>
                            setSelected(checked ? new Set(rows.map((record) => record.key)) : new Set())
                          }
                          ariaLabel={`Select every ${resource.label.toLowerCase()} on this page`}
                        />
                      </th>
                    )}
                    {columns.map((column) => {
                      const sorted = state.sort === column.name;
                      return (
                        <th
                          key={column.name}
                          scope="col"
                          aria-sort={sorted ? (state.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                          className={`admin-divider border-b px-3 py-3 font-medium whitespace-nowrap text-zinc-800 first:ps-2 dark:text-white ${ALIGN[column.align]}`}
                        >
                          {column.sortable ? (
                            <button
                              type="button"
                              onClick={() => sortBy(column)}
                              className={`admin-focus group/sort -my-1 inline-flex cursor-pointer items-center gap-1 rounded-md py-1 ${
                                column.align === 'right' ? 'flex-row-reverse' : ''
                              }`}
                            >
                              {column.label}
                              <span
                                className={
                                  sorted
                                    ? 'text-zinc-800 dark:text-white'
                                    : 'text-zinc-300 group-hover/sort:text-zinc-500 dark:text-zinc-500 dark:group-hover/sort:text-zinc-300'
                                }
                              >
                                {!sorted ? (
                                  <ChevronsUpDown className="size-3.5" aria-hidden="true" />
                                ) : state.dir === 'asc' ? (
                                  <ArrowUp className="size-3.5" aria-hidden="true" />
                                ) : (
                                  <ArrowDown className="size-3.5" aria-hidden="true" />
                                )}
                              </span>
                            </button>
                          ) : (
                            column.label
                          )}
                        </th>
                      );
                    })}
                    <th scope="col" className="admin-divider w-px border-b py-3 ps-3 pe-2">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>

                <tbody className={`transition-opacity ${loading && data ? 'opacity-50' : ''}`}>
                  {!data &&
                    Array.from({ length: 8 }, (_, index) => (
                      <tr key={index}>
                        {selectable && (
                          <td className="admin-divider border-b py-3.5 ps-2 pe-3">
                            <Skeleton className="size-[1.125rem]" />
                          </td>
                        )}
                        {columns.map((column, position) => (
                          <td key={column.name} className="admin-divider border-b px-3 py-3.5 first:ps-2">
                            <div className={`flex ${JUSTIFY[column.align]}`}>
                              <Skeleton className={`h-4 ${position === 0 ? 'w-40' : 'w-20'}`} />
                            </div>
                          </td>
                        ))}
                        <td className="admin-divider border-b" />
                      </tr>
                    ))}

                  {rows.map((record) => {
                    const checked = selected.has(record.key);
                    return (
                      <tr
                        key={record.key}
                        onClick={
                          record.can_view
                            ? () => {
                                // Dragging across a row to copy its text ends in a click too.
                                if (!window.getSelection()?.toString()) setViewing(record);
                              }
                            : undefined
                        }
                        className={`group/row ${record.can_view ? 'cursor-pointer' : ''} ${
                          checked
                            ? 'bg-zinc-800/[0.04] dark:bg-white/[0.06]'
                            : 'hover:bg-zinc-800/[0.025] dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        {selectable && (
                          <td className="admin-divider border-b py-3 ps-2 pe-3" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={checked}
                              onChange={(next) =>
                                setSelected((current) => {
                                  const copy = new Set(current);
                                  if (next) copy.add(record.key);
                                  else copy.delete(record.key);
                                  return copy;
                                })
                              }
                              ariaLabel={`Select ${nameOf(record)}`}
                            />
                          </td>
                        )}
                        {columns.map((column) => (
                          <td
                            key={column.name}
                            className={`admin-divider max-w-xs border-b px-3 py-3 text-zinc-500 first:ps-2 dark:text-zinc-300 ${ALIGN[column.align]}`}
                          >
                            <CellValue
                              column={column}
                              row={record.data}
                              strong={column.name === resource.title_column}
                            />
                          </td>
                        ))}
                        <td
                          className="admin-divider border-b py-1.5 ps-3 pe-2 text-end"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Dropdown
                            trigger={({ toggle, open }) => (
                              <Button
                                variant="subtle"
                                square
                                onClick={toggle}
                                aria-haspopup="menu"
                                aria-expanded={open}
                                aria-label={`Actions for ${nameOf(record)}`}
                              >
                                <Ellipsis className="size-4" />
                              </Button>
                            )}
                          >
                            {(close) => (
                              <>
                                {record.can_view && (
                                  <DropdownItem
                                    icon={<Eye className="size-4" />}
                                    onClick={() => {
                                      close();
                                      setViewing(record);
                                    }}
                                  >
                                    View
                                  </DropdownItem>
                                )}
                                {record.can_edit && (
                                  <DropdownItem
                                    icon={<Pencil className="size-4" />}
                                    onClick={() => {
                                      close();
                                      navigate(`/resources/${resource.slug}/${encodeURIComponent(record.key)}`);
                                    }}
                                  >
                                    Edit
                                  </DropdownItem>
                                )}
                                {actionsFor(resource.row_actions, record).length > 0 &&
                                  (record.can_view || record.can_edit) && <DropdownSeparator />}
                                {actionsFor(resource.row_actions, record).map((action) => (
                                  <DropdownItem
                                    key={action.name}
                                    destructive={action.destructive}
                                    icon={<AdminIcon name={action.icon ?? 'zap'} className="size-4" />}
                                    onClick={() => {
                                      close();
                                      runRowAction(action, record);
                                    }}
                                  >
                                    {action.label}
                                  </DropdownItem>
                                ))}
                                {record.can_delete && (
                                  <>
                                    <DropdownSeparator />
                                    <DropdownItem
                                      destructive
                                      icon={<Trash2 className="size-4" />}
                                      onClick={() => {
                                        close();
                                        deleteRecord(record);
                                      }}
                                    >
                                      Delete
                                    </DropdownItem>
                                  </>
                                )}
                              </>
                            )}
                          </Dropdown>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {data && rows.length === 0 && (
              <div className="flex flex-col items-center px-6 py-16 text-center">
                {isNarrowed(state) ? (
                  <>
                    <SearchX className="size-6 text-zinc-400" aria-hidden="true" />
                    <p className="mt-3 text-sm font-medium text-zinc-800 dark:text-white">No {noun} match</p>
                    <p className="admin-muted mt-1 text-sm">Try a different search, or remove a filter.</p>
                    <Button className="mt-4" onClick={clearNarrowing}>
                      Clear search and filters
                    </Button>
                  </>
                ) : (
                  <>
                    <AdminIcon name={resource.icon} className="size-6 text-zinc-400" />
                    <p className="mt-3 text-sm font-medium text-zinc-800 dark:text-white">No {noun} yet</p>
                    {resource.permissions.create && (
                      <>
                        <p className="admin-muted mt-1 text-sm">
                          Create the first {resource.label.toLowerCase()} to see it here.
                        </p>
                        <Link
                          to={`/resources/${resource.slug}/create`}
                          className={`${buttonClass('primary', 'sm')} mt-4`}
                        >
                          <Plus className="size-4" aria-hidden="true" />
                          New {resource.label.toLowerCase()}
                        </Link>
                      </>
                    )}
                  </>
                )}
              </div>
            )}

            {data && data.meta.total > 0 && (
              <Pagination
                meta={data.meta}
                noun={noun}
                perPageOptions={perPageOptions(resource)}
                onPage={(page) => update({ page })}
                onPerPage={(perPage) => update({ perPage })}
              />
            )}
          </>
        )}
      </div>

      {selectedRows.length > 0 && (
        // Centered under the table, which on wide screens sits beside the sidebar.
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-4 lg:ps-[17rem]">
          <div
            role="toolbar"
            aria-label="Actions for the selected rows"
            className="admin-menu animate-rise-in pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border p-1.5 shadow-lg"
          >
            <span className="px-2.5 text-sm font-medium whitespace-nowrap text-zinc-800 tabular-nums dark:text-white">
              {selectedRows.length.toLocaleString()} selected
            </span>
            <span className="mx-1 h-5 w-px shrink-0 bg-zinc-800/10 dark:bg-white/20" aria-hidden="true" />
            {resource.bulk_actions.map((action) => (
              <Button
                key={action.name}
                variant="ghost"
                onClick={() => runBulkAction(action)}
                className={action.destructive ? '!text-red-600 dark:!text-red-400' : ''}
              >
                {action.icon && <AdminIcon name={action.icon} className="size-4" />}
                {action.label}
              </Button>
            ))}
            {resource.permissions.delete && (
              <Button variant="ghost" onClick={deleteSelected} className="!text-red-600 dark:!text-red-400">
                <Trash2 className="size-4" aria-hidden="true" />
                Delete
              </Button>
            )}
            <Button variant="subtle" square onClick={() => setSelected(new Set())} aria-label="Clear selection">
              <X className="size-4" />
            </Button>
          </div>
        </div>
      )}

      <RecordDrawer
        resource={resource}
        // The drawer stays behind a confirmation, and comes back if the user cancels it.
        record={pending ? null : viewing}
        onClose={() => setViewing(null)}
        onDelete={deleteRecord}
        onRunAction={runRowAction}
      />

      <ActionModal
        action={pending?.action ?? null}
        summary={pending?.summary ?? ''}
        busy={busy}
        onClose={() => setPending(null)}
        onConfirm={(data) => {
          if (pending) void execute(pending.run, data);
        }}
      />
    </div>
  );
}
