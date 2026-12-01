import { useEffect, useState } from 'react';
import type { AdminClient } from '../api/client';
import type { DashboardWidgetDto, PanelSchemaResponse } from '../api/types';
import { ChartCard } from '../components/dashboard/ChartCard';
import { StatCard } from '../components/dashboard/StatCard';
import { TableWidgetCard } from '../components/dashboard/TableWidgetCard';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { errorMessage } from '../format';

/** The dashboard is a four-column grid on wide screens, and a widget spans one to four of them. */
const SPAN = {
  1: 'lg:col-span-1',
  2: 'sm:col-span-2 lg:col-span-2',
  3: 'sm:col-span-2 lg:col-span-3',
  4: 'sm:col-span-2 lg:col-span-4',
} as const;

function spanOf(columns: number): string {
  return SPAN[Math.min(Math.max(columns, 1), 4) as 1 | 2 | 3 | 4];
}

function greeting(name: string | undefined): string {
  const hour = new Date().getHours();
  const part = hour < 5 ? 'evening' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  const first = name?.trim().split(/\s+/)[0];
  return first ? `Good ${part}, ${first}` : `Good ${part}`;
}

export function DashboardPage({ client, panel }: { client: AdminClient; panel: PanelSchemaResponse }) {
  const [widgets, setWidgets] = useState<DashboardWidgetDto[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stale = false;
    setFailure(null);
    client
      .getDashboard()
      .then((response) => {
        if (!stale) setWidgets(response.widgets);
      })
      .catch((error: unknown) => {
        if (!stale) setFailure(errorMessage(error));
      });
    return () => {
      stale = true;
    };
  }, [client, attempt]);

  return (
    <div>
      <h1 className="text-2xl font-medium text-zinc-800 dark:text-white">{greeting(panel.user?.name)}</h1>
      <p className="admin-muted mt-2 text-base">Here’s what’s happening in {panel.brand}.</p>

      <div className="admin-divider mt-6 border-t pt-6">
        {failure ? (
          <div className="admin-card flex flex-col items-center gap-3 px-6 py-12 text-center">
            <p className="text-sm font-medium text-zinc-800 dark:text-white">Couldn’t load the dashboard</p>
            <p className="admin-muted max-w-md text-sm">{failure}</p>
            <Button onClick={() => setAttempt((count) => count + 1)}>Try again</Button>
          </div>
        ) : widgets === null ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="admin-card px-5 py-4">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="mt-3 h-7 w-16" />
              </div>
            ))}
          </div>
        ) : widgets.length === 0 ? (
          <p className="admin-muted py-12 text-center text-sm">
            Nothing to show yet. Register a resource or a widget to fill the dashboard.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {widgets.map((widget) => (
              <div key={widget.id} className={spanOf(widget.col_span)}>
                {widget.kind === 'stat' ? (
                  <StatCard stat={widget} />
                ) : widget.kind === 'chart' ? (
                  <ChartCard chart={widget} />
                ) : (
                  <TableWidgetCard widget={widget} />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
