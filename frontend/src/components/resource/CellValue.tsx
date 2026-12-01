import { useState, type ReactNode } from 'react';
import { Check, Copy, Minus } from 'lucide-react';
import type { ColumnSchemaDto } from '../../api/types';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatRelative,
  humanize,
  lookup,
} from '../../format';
import { initialsOf } from '../layout/AdminShell';
import { Badge } from '../ui/Badge';

function Empty() {
  return (
    <span className="text-zinc-400 dark:text-zinc-500" aria-label="Empty">
      —
    </span>
  );
}

function truncate(text: string, limit: number | null): string {
  return limit !== null && text.length > limit ? `${text.slice(0, limit).trimEnd()}…` : text;
}

/** One value of a record, rendered the way its column asks. */
export function CellValue({
  column,
  row,
  strong = false,
  full = false,
}: {
  column: ColumnSchemaDto;
  row: Record<string, unknown>;
  /** The record's title column, which reads as the row's name. */
  strong?: boolean;
  /** Show the whole value on as many lines as it needs, as a record's detail view does. */
  full?: boolean;
}) {
  const raw = lookup(row, column.name);
  const described = column.description_column ? lookup(row, column.description_column) : null;
  const description = described === null || described === undefined || described === '' ? null : String(described);

  if (raw === null || raw === undefined || raw === '') return <Empty />;

  const strongClass = strong || description ? 'font-medium text-zinc-800 dark:text-white' : '';
  const fit = full ? 'break-words whitespace-pre-wrap' : 'truncate';

  const content = (() => {
    switch (column.kind) {
      case 'badge': {
        const value = String(raw);
        return (
          <Badge color={column.badge_colors[value] ?? 'zinc'} dot={column.badge_dot}>
            {humanize(value)}
          </Badge>
        );
      }

      case 'boolean':
        return raw === true || raw === 1 || raw === 'true' ? (
          <Check className="inline size-4 text-emerald-600 dark:text-emerald-400" strokeWidth={2.5} aria-label="Yes" />
        ) : (
          <Minus className="inline size-4 text-zinc-300 dark:text-zinc-500" aria-label="No" />
        );

      case 'currency':
        return <span className={`tabular-nums ${strongClass}`}>{formatCurrency(raw, column.currency ?? 'USD')}</span>;

      case 'number':
        return (
          <span className={`tabular-nums ${column.mono ? 'font-mono text-[13px]' : ''} ${strongClass}`}>
            {column.prefix}
            {/* An identifier isn't a quantity, so it gets no thousands separators. */}
            {column.mono ? String(raw) : formatNumber(raw)}
            {column.suffix}
          </span>
        );

      case 'datetime':
        return (
          <time dateTime={String(raw)} title={String(raw)} className="whitespace-nowrap tabular-nums">
            {formatDateTime(raw)}
          </time>
        );

      case 'date':
        return (
          <time dateTime={String(raw)} className="whitespace-nowrap tabular-nums">
            {formatDate(raw)}
          </time>
        );

      case 'relative_time':
        return (
          <time dateTime={String(raw)} title={formatDateTime(raw)} className="whitespace-nowrap">
            {formatRelative(raw)}
          </time>
        );

      case 'avatar': {
        const name = String(raw);
        return (
          <span className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-zinc-200 text-xs font-medium text-zinc-800 dark:bg-zinc-600 dark:text-white"
            >
              {initialsOf(name)}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-medium text-zinc-800 dark:text-white">{name}</span>
              {description && (
                <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">{description}</span>
              )}
            </span>
          </span>
        );
      }

      case 'tags': {
        const tags = (Array.isArray(raw) ? raw.map(String) : String(raw).split(','))
          .map((tag) => tag.trim())
          .filter(Boolean);
        if (tags.length === 0) return <Empty />;
        const visible = full ? tags : tags.slice(0, 3);
        return (
          <span className="flex flex-wrap gap-1">
            {visible.map((tag) => (
              <Badge key={tag} size="xs">
                {tag}
              </Badge>
            ))}
            {tags.length > visible.length && <Badge size="xs">+{tags.length - visible.length}</Badge>}
          </span>
        );
      }

      case 'json': {
        if (full) {
          const pretty = typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2);
          return (
            <pre className="overflow-x-auto font-mono text-[13px] leading-5 text-zinc-600 dark:text-zinc-300">
              {pretty}
            </pre>
          );
        }
        const text = typeof raw === 'string' ? raw : JSON.stringify(raw);
        return (
          <code className="font-mono text-[13px] text-zinc-600 dark:text-zinc-300">
            {truncate(text, column.limit ?? 40)}
          </code>
        );
      }

      default: {
        const text = typeof raw === 'object' ? JSON.stringify(raw) : String(raw);
        return (
          <span className="block min-w-0">
            <span className={`block ${fit} ${column.mono ? 'font-mono text-[13px]' : ''} ${strongClass}`}>
              {column.prefix}
              {full ? text : truncate(text, column.limit)}
              {column.suffix}
            </span>
            {description && (
              <span className={`block ${fit} text-xs text-zinc-500 dark:text-zinc-400`}>{description}</span>
            )}
          </span>
        );
      }
    }
  })();

  if (!column.copyable) return content;

  return <Copyable text={typeof raw === 'object' ? JSON.stringify(raw) : String(raw)}>{content}</Copyable>;
}

function Copyable({ text, children }: { text: string; children: ReactNode }) {
  const [copied, setCopied] = useState(false);

  return (
    <span className="group/copy inline-flex max-w-full items-center gap-1">
      <span className="min-w-0">{children}</span>
      <button
        type="button"
        aria-label={copied ? 'Copied' : 'Copy'}
        onClick={(e) => {
          e.stopPropagation();
          void navigator.clipboard?.writeText(text).then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          });
        }}
        className="admin-focus flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-400 opacity-0 transition group-hover/copy:opacity-100 hover:bg-zinc-800/5 hover:text-zinc-800 focus-visible:opacity-100 dark:hover:bg-white/10 dark:hover:text-white"
      >
        {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
      </button>
    </span>
  );
}
