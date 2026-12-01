import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import type { BadgeColor, DashboardWidgetDto } from '../../api/types';
import { Link } from '../../router';
import { Badge } from '../ui/Badge';
import { AdminIcon } from '../ui/Icon';

type Stat = Extract<DashboardWidgetDto, { kind: 'stat' }>;

const STROKE: Record<BadgeColor, string> = {
  zinc: 'stroke-zinc-400 dark:stroke-zinc-400',
  emerald: 'stroke-emerald-500 dark:stroke-emerald-400',
  amber: 'stroke-amber-500 dark:stroke-amber-400',
  rose: 'stroke-rose-500 dark:stroke-rose-400',
  sky: 'stroke-sky-500 dark:stroke-sky-400',
  indigo: 'stroke-indigo-500 dark:stroke-indigo-400',
  violet: 'stroke-violet-500 dark:stroke-violet-400',
};

/** The stat's recent history, drawn across the bottom of its card. */
function Sparkline({ points, color }: { points: number[]; color: BadgeColor }) {
  const width = 200;
  const height = 32;
  const inset = 2;
  const low = Math.min(...points);
  const span = Math.max(...points) - low || 1;

  const path = points
    .map((point, index) => {
      const x = inset + (index / (points.length - 1)) * (width - inset * 2);
      const y = height - inset - ((point - low) / span) * (height - inset * 2);
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="mt-3 h-8 w-full" aria-hidden="true">
      <path
        d={path}
        fill="none"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        className={STROKE[color]}
      />
    </svg>
  );
}

export function StatCard({ stat }: { stat: Stat }) {
  const trendColor: BadgeColor =
    stat.trend_direction === 'up' ? 'emerald' : stat.trend_direction === 'down' ? 'rose' : 'zinc';

  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="admin-muted truncate text-sm">{stat.label}</span>
        {stat.icon && <AdminIcon name={stat.icon} className="size-4 shrink-0 text-zinc-400" />}
      </div>
      <div className="mt-2 truncate text-2xl font-medium text-zinc-800 tabular-nums dark:text-white">{stat.value}</div>
      {(stat.trend || stat.description) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
          {stat.trend && (
            <Badge color={trendColor} size="xs" className="tabular-nums">
              {stat.trend_direction === 'up' && <ArrowUpRight className="size-3" aria-label="Up" />}
              {stat.trend_direction === 'down' && <ArrowDownRight className="size-3" aria-label="Down" />}
              {stat.trend}
            </Badge>
          )}
          {stat.description && <span className="admin-muted text-xs">{stat.description}</span>}
        </div>
      )}
      {stat.sparkline.length >= 2 && <Sparkline points={stat.sparkline} color={stat.color} />}
    </>
  );

  if (stat.href) {
    return (
      <Link
        to={stat.href}
        className="admin-card admin-focus block h-full px-5 py-4 transition-colors hover:border-zinc-300 dark:hover:border-white/20 dark:hover:bg-white/10"
      >
        {body}
      </Link>
    );
  }

  return <div className="admin-card h-full px-5 py-4">{body}</div>;
}
