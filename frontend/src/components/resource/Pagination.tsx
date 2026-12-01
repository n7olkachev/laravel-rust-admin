import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type { PaginationMetaDto } from '../../api/types';
import { Button } from '../ui/Button';

/** The pages to link to: both ends, the current page's neighbors, and gaps between them. */
export function pageWindow(current: number, last: number): Array<number | 'gap'> {
  const wanted = new Set([1, last, current - 1, current, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((page) => wanted.add(page));
  if (current >= last - 2) [last - 3, last - 2, last - 1].forEach((page) => wanted.add(page));

  const pages = Array.from(wanted)
    .filter((page) => page >= 1 && page <= last)
    .sort((a, b) => a - b);

  const out: Array<number | 'gap'> = [];
  let previous = 0;
  for (const page of pages) {
    if (page - previous === 2) out.push(previous + 1);
    else if (page - previous > 2) out.push('gap');
    out.push(page);
    previous = page;
  }
  return out;
}

export function Pagination({
  meta,
  noun,
  perPageOptions,
  onPage,
  onPerPage,
}: {
  meta: PaginationMetaDto;
  /** What the rows are called, in the plural and lowercase, such as `posts`. */
  noun: string;
  perPageOptions: number[];
  onPage: (page: number) => void;
  onPerPage: (perPage: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pt-3">
      <p className="text-sm text-zinc-500 tabular-nums dark:text-zinc-400">
        {meta.total === 0 ? (
          `No ${noun}`
        ) : (
          <>
            Showing <span className="font-medium text-zinc-800 dark:text-white">{meta.from?.toLocaleString()}</span> to{' '}
            <span className="font-medium text-zinc-800 dark:text-white">{meta.to?.toLocaleString()}</span> of{' '}
            <span className="font-medium text-zinc-800 dark:text-white">{meta.total.toLocaleString()}</span> {noun}
          </>
        )}
      </p>

      <div className="flex items-center gap-4">
        {perPageOptions.length > 1 && (
          <label className="flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
            <span className="hidden sm:inline">Per page</span>
            <span className="relative">
              <select
                value={meta.per_page}
                onChange={(e) => onPerPage(Number(e.target.value))}
                className="admin-focus h-8 cursor-pointer appearance-none rounded-md border border-zinc-200 border-b-zinc-300/80 bg-white ps-2.5 pe-7 text-sm font-medium text-zinc-800 shadow-xs tabular-nums dark:border-zinc-600 dark:bg-zinc-700 dark:text-white dark:shadow-none"
              >
                {perPageOptions.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute end-2 top-1/2 size-3.5 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
            </span>
          </label>
        )}

        {meta.last_page > 1 && (
          <nav aria-label="Pagination" className="flex items-center gap-1">
            <Button
              variant="ghost"
              square
              disabled={meta.current_page <= 1}
              onClick={() => onPage(meta.current_page - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <div className="hidden items-center gap-1 sm:flex">
              {pageWindow(meta.current_page, meta.last_page).map((page, index) =>
                page === 'gap' ? (
                  <span key={`gap-${index}`} className="w-8 text-center text-sm text-zinc-400" aria-hidden="true">
                    …
                  </span>
                ) : (
                  <button
                    key={page}
                    type="button"
                    onClick={() => onPage(page)}
                    aria-current={page === meta.current_page ? 'page' : undefined}
                    aria-label={`Page ${page}`}
                    className={`admin-focus h-8 min-w-8 cursor-pointer rounded-md px-2 text-sm font-medium tabular-nums transition-colors ${
                      page === meta.current_page
                        ? 'bg-zinc-800/10 text-zinc-800 dark:bg-white/20 dark:text-white'
                        : 'text-zinc-500 hover:bg-zinc-800/5 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white'
                    }`}
                  >
                    {page}
                  </button>
                ),
              )}
            </div>
            <span className="px-2 text-sm text-zinc-500 tabular-nums sm:hidden dark:text-zinc-400">
              {meta.current_page} / {meta.last_page}
            </span>
            <Button
              variant="ghost"
              square
              disabled={meta.current_page >= meta.last_page}
              onClick={() => onPage(meta.current_page + 1)}
              aria-label="Next page"
            >
              <ChevronRight className="size-4" />
            </Button>
          </nav>
        )}
      </div>
    </div>
  );
}
