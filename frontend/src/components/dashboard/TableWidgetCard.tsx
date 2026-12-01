import type { DashboardWidgetDto } from '../../api/types';
import { humanize } from '../../format';
import { Link, useRouter } from '../../router';
import { Badge } from '../ui/Badge';

type TableWidget = Extract<DashboardWidgetDto, { kind: 'table' }>;

const ALIGN = { left: 'text-start', center: 'text-center', right: 'text-end' } as const;

export function TableWidgetCard({ widget }: { widget: TableWidget }) {
  const { navigate } = useRouter();

  return (
    <section className="admin-card h-full p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="admin-heading truncate text-sm">{widget.title}</h3>
          {widget.subtitle && <p className="admin-muted mt-1 truncate text-sm">{widget.subtitle}</p>}
        </div>
        {widget.action_label && widget.action_href && (
          <Link
            to={widget.action_href}
            className="admin-focus shrink-0 rounded-md text-sm font-medium text-zinc-800 underline decoration-zinc-800/20 underline-offset-4 hover:decoration-current dark:text-white dark:decoration-white/20"
          >
            {widget.action_label}
          </Link>
        )}
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="admin-divider border-b">
              {widget.columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={`px-3 py-2.5 font-medium text-zinc-800 first:ps-0 last:pe-0 dark:text-white ${ALIGN[column.align]}`}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/10 dark:divide-white/10">
            {widget.rows.length === 0 && (
              <tr>
                <td colSpan={widget.columns.length} className="admin-muted py-8 text-center">
                  Nothing here yet.
                </td>
              </tr>
            )}
            {widget.rows.map((row) => (
              <tr
                key={row.key}
                onClick={row.href ? () => navigate(row.href!) : undefined}
                className={row.href ? 'cursor-pointer hover:bg-zinc-800/[0.03] dark:hover:bg-white/5' : undefined}
              >
                {widget.columns.map((column, index) => {
                  const value = row.cells[column.key];
                  const text = value === null || value === undefined || value === '' ? null : String(value);
                  const badged = Object.keys(column.badge_colors).length > 0;
                  return (
                    <td
                      key={column.key}
                      className={`px-3 py-2.5 first:ps-0 last:pe-0 ${ALIGN[column.align]} ${
                        column.align === 'right' ? 'tabular-nums' : ''
                      } ${index === 0 ? 'font-medium text-zinc-800 dark:text-white' : 'text-zinc-500 dark:text-zinc-300'}`}
                    >
                      {text === null ? (
                        <span className="text-zinc-400 dark:text-zinc-500">—</span>
                      ) : badged ? (
                        <Badge color={column.badge_colors[text] ?? 'zinc'} dot>
                          {humanize(text)}
                        </Badge>
                      ) : (
                        text
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
