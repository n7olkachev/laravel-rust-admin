/**
 * Wire protocol types mirroring `crates/laravel-rust-admin/src/protocol.rs` 1:1.
 *
 * Designed as the first consumer of `laravel-rust-typescript-bridge`: once the bridge
 * codegen is ready, this file can be replaced directly by its generated output with
 * zero component or hook changes.
 */

export type AccentColor = 'zinc' | 'indigo' | 'blue' | 'emerald' | 'amber' | 'rose' | 'violet';

export type BadgeColor = 'zinc' | 'emerald' | 'amber' | 'rose' | 'sky' | 'indigo' | 'violet';

export type SortDirection = 'asc' | 'desc';

export interface ShellBootstrap {
  base_path: string;
  api_base: string;
  brand: string;
  subtitle: string | null;
  accent: AccentColor;
  logout_url: string | null;
}

export interface AdminUserDto {
  name: string;
  email: string | null;
  avatar_url: string | null;
  role: string | null;
}

export interface NavigationBadgeDto {
  label: string;
  color: BadgeColor;
}

export interface ResourcePermissionsDto {
  view_any: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
}

export interface PanelSchemaResponse {
  brand: string;
  subtitle: string | null;
  base_path: string;
  accent: AccentColor;
  logout_url: string | null;
  user: AdminUserDto | null;
  resources: ResourceSchemaDto[];
}

export interface ResourceSchemaDto {
  slug: string;
  label: string;
  plural_label: string;
  icon: string;
  navigation_group: string | null;
  navigation_sort: number;
  navigation_badge: NavigationBadgeDto | null;
  key_column: string;
  title_column: string | null;
  permissions: ResourcePermissionsDto;
  per_page_options: number[];
  default_per_page: number;
  searchable: boolean;
  exportable: boolean;
  default_sort: DefaultSortDto | null;
  columns: ColumnSchemaDto[];
  filters: FilterSchemaDto[];
  tabs: TableTabSchemaDto[];
  row_actions: ActionSchemaDto[];
  bulk_actions: ActionSchemaDto[];
  form_sections: FormSectionSchemaDto[];
}

export interface DefaultSortDto {
  column: string;
  direction: SortDirection;
}

export type ColumnKind =
  | 'text'
  | 'badge'
  | 'boolean'
  | 'number'
  | 'currency'
  | 'datetime'
  | 'date'
  | 'relative_time'
  | 'avatar'
  | 'tags'
  | 'json';

export type ColumnAlign = 'left' | 'center' | 'right';

export interface ColumnSchemaDto {
  name: string;
  label: string;
  kind: ColumnKind;
  align: ColumnAlign;
  sortable: boolean;
  searchable: boolean;
  toggleable: boolean;
  hidden_by_default: boolean;
  copyable: boolean;
  mono: boolean;
  prefix: string | null;
  suffix: string | null;
  currency: string | null;
  description_column: string | null;
  limit: number | null;
  badge_colors: Record<string, BadgeColor>;
  badge_dot: boolean;
}

export interface SelectOptionDto {
  value: string;
  label: string;
  description: string | null;
}

export type FilterKindDto =
  | { kind: 'select'; options: SelectOptionDto[] }
  | { kind: 'boolean'; true_label: string; false_label: string }
  | { kind: 'date_range' }
  | { kind: 'text'; placeholder: string | null };

export interface FilterSchemaDto {
  name: string;
  label: string;
  control: FilterKindDto;
}

export interface TableTabSchemaDto {
  key: string;
  label: string;
  badge_color: BadgeColor | null;
}

export type FieldKind =
  | 'text'
  | 'email'
  | 'url'
  | 'password'
  | 'textarea'
  | 'number'
  | 'decimal'
  | 'select'
  | 'radio'
  | 'toggle'
  | 'checkbox'
  | 'date'
  | 'datetime'
  | 'civil_datetime'
  | 'tags'
  | 'json'
  | 'readonly';

export interface FormSectionSchemaDto {
  title: string | null;
  description: string | null;
  columns: number;
  fields: FieldSchemaDto[];
}

export interface FieldSchemaDto {
  name: string;
  label: string;
  kind: FieldKind;
  required: boolean;
  nullable: boolean;
  disabled: boolean;
  placeholder: string | null;
  helper: string | null;
  prefix: string | null;
  suffix: string | null;
  rows: number | null;
  min: number | null;
  max: number | null;
  max_length: number | null;
  column_span: number;
  default_value: unknown;
  options: SelectOptionDto[];
  create_only: boolean;
  edit_only: boolean;
}

export interface ActionConfirmationDto {
  title: string;
  description: string;
  confirm_label: string;
}

export interface ActionSchemaDto {
  name: string;
  label: string;
  icon: string | null;
  destructive: boolean;
  confirmation: ActionConfirmationDto | null;
  fields: FieldSchemaDto[];
}

export interface RecordEnvelopeDto {
  key: string;
  title: string | null;
  data: Record<string, unknown>;
  can_view: boolean;
  can_edit: boolean;
  can_delete: boolean;
  /** The names of the row actions that apply to the record and that the user may run on it. */
  actions: string[];
}

export interface PaginationMetaDto {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from: number | null;
  to: number | null;
}

export interface ResourceListResponse {
  data: RecordEnvelopeDto[];
  meta: PaginationMetaDto;
  tab_counts: Record<string, number>;
}

export interface RecordResponse {
  record: RecordEnvelopeDto;
  message: string | null;
}

export interface RunRowActionRequest {
  data: Record<string, unknown>;
}

export interface RunBulkActionRequest {
  ids: string[];
  data: Record<string, unknown>;
}

export interface ActionResponse {
  message: string;
  affected: number;
  redirect_to: string | null;
  refresh: boolean;
}

export interface GlobalSearchHitDto {
  key: string;
  title: string;
  subtitle: string | null;
}

export interface GlobalSearchGroupDto {
  resource_slug: string;
  resource_label: string;
  icon: string;
  hits: GlobalSearchHitDto[];
}

export interface GlobalSearchResponse {
  query: string;
  groups: GlobalSearchGroupDto[];
}

export type TrendDirection = 'up' | 'down' | 'neutral';

export type ChartStyle = 'bar' | 'area' | 'horizontal_bar';

export interface ChartPointDto {
  label: string;
  value: number;
  color: BadgeColor | null;
}

export interface TableWidgetColumnDto {
  key: string;
  label: string;
  align: ColumnAlign;
  badge_colors: Record<string, BadgeColor>;
}

export interface TableWidgetRowDto {
  key: string;
  href: string | null;
  cells: Record<string, unknown>;
}

export type DashboardWidgetDto =
  | {
      kind: 'stat';
      id: string;
      label: string;
      value: string;
      description: string | null;
      trend: string | null;
      trend_direction: TrendDirection | null;
      icon: string | null;
      color: BadgeColor;
      sparkline: number[];
      href: string | null;
      col_span: number;
    }
  | {
      kind: 'chart';
      id: string;
      title: string;
      subtitle: string | null;
      style: ChartStyle;
      points: ChartPointDto[];
      value_prefix: string | null;
      value_suffix: string | null;
      col_span: number;
    }
  | {
      kind: 'table';
      id: string;
      title: string;
      subtitle: string | null;
      action_label: string | null;
      action_href: string | null;
      columns: TableWidgetColumnDto[];
      rows: TableWidgetRowDto[];
      col_span: number;
    };

export interface DashboardResponse {
  widgets: DashboardWidgetDto[];
}

export interface ValidationErrorResponse {
  message: string;
  errors: Record<string, string[]>;
}
