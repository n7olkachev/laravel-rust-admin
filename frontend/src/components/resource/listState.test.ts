import { describe, expect, it } from 'vitest';
import type { ColumnSchemaDto, ResourceSchemaDto } from '../../api/types';
import {
  defaultListState,
  isNarrowed,
  perPageOptions,
  readListState,
  toListParams,
  writeListState,
  type ListState,
} from './listState';

function column(name: string, sortable: boolean): ColumnSchemaDto {
  return {
    name,
    label: name,
    kind: 'text',
    align: 'left',
    sortable,
    searchable: false,
    toggleable: true,
    hidden_by_default: false,
    copyable: false,
    mono: false,
    prefix: null,
    suffix: null,
    currency: null,
    description_column: null,
    limit: null,
    badge_colors: {},
    badge_dot: false,
  };
}

const resource: ResourceSchemaDto = {
  slug: 'orders',
  label: 'Order',
  plural_label: 'Orders',
  icon: 'shopping-bag',
  navigation_group: null,
  navigation_sort: 0,
  navigation_badge: null,
  key_column: 'id',
  title_column: 'number',
  permissions: { view_any: true, create: true, edit: true, delete: true },
  per_page_options: [10, 25, 50, 100],
  default_per_page: 15,
  searchable: true,
  exportable: true,
  default_sort: { column: 'placed_at', direction: 'desc' },
  columns: [column('number', true), column('email', false), column('placed_at', true)],
  filters: [{ name: 'status', label: 'Status', control: { kind: 'select', options: [] } }],
  tabs: [
    { key: 'all', label: 'All', badge_color: null },
    { key: 'pending', label: 'Pending', badge_color: null },
  ],
  row_actions: [],
  bulk_actions: [],
  form_sections: [],
};

describe('defaultListState', () => {
  it("starts on the first page of the first tab, in the resource's own order", () => {
    expect(defaultListState(resource)).toEqual({
      page: 1,
      perPage: 15,
      search: '',
      sort: 'placed_at',
      dir: 'desc',
      tab: 'all',
      filters: {},
    });
  });

  it('has no tab or sort when the resource defines none', () => {
    const plain = { ...resource, tabs: [], default_sort: null };
    expect(defaultListState(plain)).toMatchObject({ tab: null, sort: null, dir: 'asc' });
  });
});

describe('readListState', () => {
  it('reads everything the URL says', () => {
    const search = '?tab=pending&search=ada&filter%5Bstatus%5D=paid&sort=number&dir=desc&per_page=25&page=3';
    expect(readListState(resource, search)).toEqual({
      page: 3,
      perPage: 25,
      search: 'ada',
      sort: 'number',
      dir: 'desc',
      tab: 'pending',
      filters: { status: 'paid' },
    });
  });

  it('sorts ascending when the URL names a column without a direction', () => {
    expect(readListState(resource, '?sort=number')).toMatchObject({ sort: 'number', dir: 'asc' });
  });

  it('ignores what the resource does not define', () => {
    const state = readListState(resource, '?sort=email&tab=archived&per_page=7&page=-2&filter%5Bsecret%5D=1');
    expect(state).toEqual(defaultListState(resource));
  });

  it('ignores a page that is not a whole number', () => {
    expect(readListState(resource, '?page=2.5').page).toBe(1);
    expect(readListState(resource, '?page=two').page).toBe(1);
  });
});

describe('writeListState', () => {
  it('writes nothing for the defaults', () => {
    expect(writeListState(resource, defaultListState(resource))).toBe('');
  });

  it('writes only what differs from the defaults', () => {
    const state: ListState = { ...defaultListState(resource), page: 2, filters: { status: 'paid' } };
    expect(writeListState(resource, state)).toBe('?filter%5Bstatus%5D=paid&page=2');
  });

  it('writes the direction when only the direction changed', () => {
    const state: ListState = { ...defaultListState(resource), dir: 'asc' };
    expect(writeListState(resource, state)).toBe('?sort=placed_at&dir=asc');
  });

  it('round-trips through the URL', () => {
    const state: ListState = {
      page: 4,
      perPage: 50,
      search: 'ada & co',
      sort: 'number',
      dir: 'asc',
      tab: 'pending',
      filters: { status: 'paid' },
    };
    expect(readListState(resource, writeListState(resource, state))).toEqual(state);
  });
});

describe('toListParams', () => {
  it('leaves out an empty search and a missing sort', () => {
    const plain = { ...resource, tabs: [], default_sort: null };
    expect(toListParams(defaultListState(plain))).toEqual({
      page: 1,
      per_page: 15,
      search: undefined,
      sort: undefined,
      dir: undefined,
      tab: undefined,
      filters: {},
    });
  });

  it('sends the direction with the sort', () => {
    expect(toListParams(defaultListState(resource))).toMatchObject({ sort: 'placed_at', dir: 'desc', tab: 'all' });
  });
});

describe('perPageOptions', () => {
  it('offers the default size among the others, in order', () => {
    expect(perPageOptions(resource)).toEqual([10, 15, 25, 50, 100]);
  });

  it('does not repeat a default that is already an option', () => {
    expect(perPageOptions({ ...resource, default_per_page: 25 })).toEqual([10, 25, 50, 100]);
  });
});

describe('isNarrowed', () => {
  it('is true once a search or a filter is set', () => {
    const state = defaultListState(resource);
    expect(isNarrowed(state)).toBe(false);
    expect(isNarrowed({ ...state, tab: 'pending', page: 2 })).toBe(false);
    expect(isNarrowed({ ...state, search: 'ada' })).toBe(true);
    expect(isNarrowed({ ...state, filters: { status: 'paid' } })).toBe(true);
  });
});
