import type { ListParams } from '../../api/client';
import type { ResourceSchemaDto, SortDirection } from '../../api/types';

/** Everything that decides which rows the table shows. It lives in the URL's query string. */
export interface ListState {
  page: number;
  perPage: number;
  search: string;
  sort: string | null;
  dir: SortDirection;
  tab: string | null;
  filters: Record<string, string>;
}

/** The table's state when the URL says nothing: the first page of the first tab, unfiltered. */
export function defaultListState(resource: ResourceSchemaDto): ListState {
  return {
    page: 1,
    perPage: resource.default_per_page,
    search: '',
    sort: resource.default_sort?.column ?? null,
    dir: resource.default_sort?.direction ?? 'asc',
    tab: resource.tabs[0]?.key ?? null,
    filters: {},
  };
}

/** Reads the table's state from a query string, ignoring anything the resource doesn't define. */
export function readListState(resource: ResourceSchemaDto, search: string): ListState {
  const query = new URLSearchParams(search);
  const state = defaultListState(resource);

  const page = Number(query.get('page'));
  if (Number.isInteger(page) && page >= 1) state.page = page;

  const perPage = Number(query.get('per_page'));
  if (perPageOptions(resource).includes(perPage)) state.perPage = perPage;

  state.search = query.get('search') ?? '';

  const sort = query.get('sort');
  if (sort && resource.columns.some((column) => column.sortable && column.name === sort)) {
    state.sort = sort;
    state.dir = query.get('dir') === 'desc' ? 'desc' : 'asc';
  }

  const tab = query.get('tab');
  if (tab && resource.tabs.some((candidate) => candidate.key === tab)) state.tab = tab;

  for (const filter of resource.filters) {
    const value = query.get(`filter[${filter.name}]`);
    if (value) state.filters[filter.name] = value;
  }

  return state;
}

/** The query string for a state, leaving out whatever matches the defaults. */
export function writeListState(resource: ResourceSchemaDto, state: ListState): string {
  const defaults = defaultListState(resource);
  const query = new URLSearchParams();

  if (state.tab && state.tab !== defaults.tab) query.set('tab', state.tab);
  if (state.search) query.set('search', state.search);
  for (const [name, value] of Object.entries(state.filters)) {
    if (value) query.set(`filter[${name}]`, value);
  }
  if (state.sort && (state.sort !== defaults.sort || state.dir !== defaults.dir)) {
    query.set('sort', state.sort);
    query.set('dir', state.dir);
  }
  if (state.perPage !== defaults.perPage) query.set('per_page', String(state.perPage));
  if (state.page > 1) query.set('page', String(state.page));

  const text = query.toString();
  return text ? `?${text}` : '';
}

/** The request parameters for a state. */
export function toListParams(state: ListState): ListParams {
  return {
    page: state.page,
    per_page: state.perPage,
    search: state.search || undefined,
    sort: state.sort ?? undefined,
    dir: state.sort ? state.dir : undefined,
    tab: state.tab ?? undefined,
    filters: state.filters,
  };
}

/** The page sizes to offer, which always include the resource's default size. */
export function perPageOptions(resource: ResourceSchemaDto): number[] {
  return Array.from(new Set([...resource.per_page_options, resource.default_per_page])).sort((a, b) => a - b);
}

/** Whether the user narrowed the table with a search or a filter. */
export function isNarrowed(state: ListState): boolean {
  return state.search !== '' || Object.values(state.filters).some(Boolean);
}
