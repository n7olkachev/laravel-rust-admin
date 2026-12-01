import type {
  ActionResponse,
  DashboardResponse,
  GlobalSearchResponse,
  PanelSchemaResponse,
  RecordResponse,
  ResourceListResponse,
  RunBulkActionRequest,
  RunRowActionRequest,
  ShellBootstrap,
  SortDirection,
  ValidationErrorResponse,
} from './types';

/** Fired on `window` when a request finds that the user's session is no longer valid. */
export const SESSION_EXPIRED_EVENT = 'laravel-admin:session-expired';

export class ApiError extends Error {
  status: number;
  validationErrors: Record<string, string[]> | null;

  constructor(status: number, message: string, validationErrors: Record<string, string[]> | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.validationErrors = validationErrors;
  }
}

export function readBootstrap(): ShellBootstrap {
  const el = document.getElementById('laravel-admin-bootstrap');
  if (el?.textContent) {
    try {
      return JSON.parse(el.textContent) as ShellBootstrap;
    } catch {
      // fall through to dev defaults
    }
  }
  return {
    base_path: '/admin',
    api_base: '/admin/api',
    brand: 'Admin',
    subtitle: null,
    accent: 'zinc',
    logout_url: null,
  };
}

/** The session's CSRF token, which the shell renders into a `<meta>` tag. */
function csrfToken(): string {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]');
  return meta?.content ?? '';
}

/**
 * The `XSRF-TOKEN` cookie, which Laravel refreshes on every response. The token in the `<meta>`
 * tag goes stale when the session's token changes, such as after logging in from another tab.
 */
function xsrfCookie(): string {
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export interface ListParams {
  page?: number;
  per_page?: number;
  search?: string;
  sort?: string;
  dir?: SortDirection;
  tab?: string;
  filters?: Record<string, string>;
}

function buildListQuery(params: ListParams): string {
  const sp = new URLSearchParams();
  if (params.page && params.page > 1) sp.set('page', String(params.page));
  if (params.per_page) sp.set('per_page', String(params.per_page));
  if (params.search) sp.set('search', params.search);
  if (params.sort) sp.set('sort', params.sort);
  if (params.dir) sp.set('dir', params.dir);
  if (params.tab) sp.set('tab', params.tab);
  if (params.filters) {
    for (const [key, val] of Object.entries(params.filters)) {
      if (val !== '') {
        sp.set(`filter[${key}]`, val);
      }
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export class AdminClient {
  readonly apiBase: string;

  constructor(apiBase: string) {
    this.apiBase = apiBase.replace(/\/$/, '');
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const method = (init.method ?? 'GET').toUpperCase();
    const headers = new Headers(init.headers);
    headers.set('Accept', 'application/json');
    headers.set('X-Requested-With', 'XMLHttpRequest');

    if (method !== 'GET' && method !== 'HEAD') {
      // Laravel prefers `X-CSRF-TOKEN` when both are present, so only one is sent: the cookie's
      // token when there is one, since it's the fresher of the two.
      const cookie = xsrfCookie();
      if (cookie) {
        headers.set('X-XSRF-TOKEN', cookie);
      } else {
        const token = csrfToken();
        if (token) headers.set('X-CSRF-TOKEN', token);
      }
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
    }

    const res = await fetch(`${this.apiBase}${path}`, {
      ...init,
      method,
      headers,
      credentials: 'same-origin',
    });

    if (res.status === 401 || res.status === 419) {
      // The session ended, or its CSRF token changed. Every request will fail the same way
      // until the page reloads, so tell the app once instead of each caller.
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
    }

    if (!res.ok) {
      let message = `Request failed (${res.status})`;
      let validationErrors: Record<string, string[]> | null = null;
      try {
        const body = (await res.json()) as Partial<ValidationErrorResponse> & { error?: string };
        if (body.message) message = body.message;
        else if (body.error) message = body.error;
        if (res.status === 422 && body.errors && typeof body.errors === 'object') {
          validationErrors = body.errors;
        }
      } catch {
        // non-json error body
      }
      throw new ApiError(res.status, message, validationErrors);
    }

    return (await res.json()) as T;
  }

  getPanel(): Promise<PanelSchemaResponse> {
    return this.request<PanelSchemaResponse>('/panel');
  }

  getDashboard(): Promise<DashboardResponse> {
    return this.request<DashboardResponse>('/dashboard');
  }

  globalSearch(query: string): Promise<GlobalSearchResponse> {
    const qs = new URLSearchParams({ q: query }).toString();
    return this.request<GlobalSearchResponse>(`/search?${qs}`);
  }

  listRecords(slug: string, params: ListParams = {}): Promise<ResourceListResponse> {
    return this.request<ResourceListResponse>(`/resources/${encodeURIComponent(slug)}${buildListQuery(params)}`);
  }

  exportCsvUrl(slug: string, params: ListParams = {}): string {
    return `${this.apiBase}/resources/${encodeURIComponent(slug)}/export${buildListQuery(params)}`;
  }

  getRecord(slug: string, id: string): Promise<RecordResponse> {
    return this.request<RecordResponse>(this.recordPath(slug, id));
  }

  private recordPath(slug: string, id: string): string {
    return `/resources/${encodeURIComponent(slug)}/records/${encodeURIComponent(id)}`;
  }

  createRecord(slug: string, payload: Record<string, unknown>): Promise<RecordResponse> {
    return this.request<RecordResponse>(`/resources/${encodeURIComponent(slug)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateRecord(slug: string, id: string, payload: Record<string, unknown>): Promise<RecordResponse> {
    return this.request<RecordResponse>(this.recordPath(slug, id), {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  deleteRecord(slug: string, id: string): Promise<ActionResponse> {
    return this.request<ActionResponse>(this.recordPath(slug, id), { method: 'DELETE' });
  }

  runRowAction(
    slug: string,
    id: string,
    action: string,
    body: RunRowActionRequest = { data: {} },
  ): Promise<ActionResponse> {
    return this.request<ActionResponse>(`${this.recordPath(slug, id)}/actions/${encodeURIComponent(action)}`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  runBulkAction(slug: string, action: string, body: RunBulkActionRequest): Promise<ActionResponse> {
    return this.request<ActionResponse>(`/resources/${encodeURIComponent(slug)}/bulk/${encodeURIComponent(action)}`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }
}
