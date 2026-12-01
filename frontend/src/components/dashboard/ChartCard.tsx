import { useId, useState } from 'react';
import type { BadgeColor, ChartPointDto, DashboardWidgetDto } from '../../api/types';

type Chart = Extract<DashboardWidgetDto, { kind: 'chart' }>;

/** A point without a color of its own is drawn in the chart's main ink. */
const INK = 'bg-zinc-800 dark:bg-white';

const FILL: Record<BadgeColor, string> = {
  zinc: 'bg-zinc-400 dark:bg-zinc-400',
  emerald: 'bg-emerald-500 dark:bg-emerald-400',
  amber: 'bg-amber-400 dark:bg-amber-400',
  rose: 'bg-rose-500 dark:bg-rose-400',
  sky: 'bg-sky-500 dark:bg-sky-400',
  indigo: 'bg-indigo-500 dark:bg-indigo-400',
  violet: 'bg-violet-500 dark:bg-violet-400',
};

function formatValue(value: number, chart: Chart): string {
  const number = value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return `${chart.value_prefix ?? ''}${number}${chart.value_suffix ?? ''}`;
}

export function ChartCard({ chart }: { chart: Chart }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const peak = Math.max(...chart.points.map((point) => point.value), 0) || 1;
  const focused = hovered !== null ? chart.points[hovered] : undefined;

  return (
    <section className="admin-card flex h-full flex-col p-5">
      <div className="flex min-h-10 items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="admin-heading truncate text-sm">{chart.title}</h3>
          {chart.subtitle && <p className="admin-muted mt-1 truncate text-sm">{chart.subtitle}</p>}
        </div>
        {focused && (
          <div className="shrink-0 text-end text-sm" aria-live="polite">
            <div className="font-medium text-zinc-800 tabular-nums dark:text-white">
              {formatValue(focused.value, chart)}
            </div>
            <div className="admin-muted text-xs">{focused.label}</div>
          </div>
        )}
      </div>

      {chart.points.length === 0 ? (
        <p className="admin-muted flex flex-1 items-center justify-center py-10 text-sm">No data yet.</p>
      ) : chart.style === 'horizontal_bar' ? (
        <HorizontalBars chart={chart} peak={peak} />
      ) : chart.style === 'area' ? (
        <Area points={chart.points} peak={peak} hovered={hovered} onHover={setHovered} />
      ) : (
        <Bars points={chart.points} peak={peak} hovered={hovered} onHover={setHovered} />
      )}
    </section>
  );
}

/**
 * The labels under a chart's points. Only as many as fit are shown, each centered under its
 * point and free to be wider than the point itself.
 */
function AxisLabels({ points, centered }: { points: ChartPointDto[]; centered: boolean }) {
  const every = Math.max(1, Math.ceil(points.length / 6));
  const last = points.length - 1;

  return (
    <div className="admin-divider admin-muted relative mt-0 h-7 border-t text-xs">
      {points.map((point, index) => {
        // Evenly spaced labels, counted back from the newest point so it's always labelled.
        if ((last - index) % every !== 0) return null;
        const position = centered ? (index + 0.5) / points.length : last === 0 ? 0.5 : index / last;
        const edge =
          !centered && index === 0
            ? 'translate-x-0'
            : !centered && index === last
              ? '-translate-x-full'
              : '-translate-x-1/2';
        return (
          <span
            key={`${point.label}:${index}`}
            className={`absolute top-2 whitespace-nowrap ${edge}`}
            style={{ left: `${position * 100}%` }}
          >
            {point.label}
          </span>
        );
      })}
    </div>
  );
}

function HorizontalBars({ chart, peak }: { chart: Chart; peak: number }) {
  return (
    <ul className="mt-4 flex flex-col gap-3">
      {chart.points.map((point) => (
        <li key={point.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-zinc-800 dark:text-white">{point.label}</span>
            <span className="admin-muted shrink-0 tabular-nums">{formatValue(point.value, chart)}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-800/10 dark:bg-white/10">
            <div
              className={`h-full rounded-full ${point.color ? FILL[point.color] : INK}`}
              style={{ width: `${Math.max((point.value / peak) * 100, point.value > 0 ? 1.5 : 0)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Bars({
  points,
  peak,
  hovered,
  onHover,
}: {
  points: ChartPointDto[];
  peak: number;
  hovered: number | null;
  onHover: (index: number | null) => void;
}) {
  return (
    <div className="mt-4 flex flex-1 flex-col" onMouseLeave={() => onHover(null)}>
      <div className="flex min-h-40 flex-1 items-end gap-1.5">
        {points.map((point, index) => (
          <div
            key={`${point.label}:${index}`}
            onMouseEnter={() => onHover(index)}
            className="flex h-full flex-1 items-end"
          >
            <div
              className={`w-full rounded-t-sm transition-opacity ${point.color ? FILL[point.color] : INK} ${
                hovered !== null && hovered !== index ? 'opacity-40' : ''
              }`}
              style={{ height: `${Math.max((point.value / peak) * 100, point.value > 0 ? 1.5 : 0)}%` }}
            />
          </div>
        ))}
      </div>
      <AxisLabels points={points} centered />
    </div>
  );
}

function Area({
  points,
  peak,
  hovered,
  onHover,
}: {
  points: ChartPointDto[];
  peak: number;
  hovered: number | null;
  onHover: (index: number | null) => void;
}) {
  const gradient = useId();
  const width = 600;
  const height = 160;
  const inset = 4;

  const coordinates = points.map((point, index) => ({
    x: points.length === 1 ? width / 2 : inset + (index / (points.length - 1)) * (width - inset * 2),
    y: height - inset - (point.value / peak) * (height - inset * 2),
  }));
  const line = coordinates
    .map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(' ');
  const area = `${line} L${coordinates[coordinates.length - 1].x.toFixed(1)} ${height} L${coordinates[0].x.toFixed(1)} ${height} Z`;
  const marker = hovered !== null ? coordinates[hovered] : undefined;

  return (
    <div className="mt-4 flex flex-1 flex-col">
      <div className="relative min-h-40 flex-1" onMouseLeave={() => onHover(null)}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full text-zinc-800 dark:text-white"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.16" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill={`url(#${gradient})`} />
          <path
            d={line}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
        </svg>
        {/* One hover target per point, so the nearest point lights up anywhere in its column. */}
        <div className="absolute inset-0 flex">
          {points.map((point, index) => (
            <div key={`${point.label}:${index}`} className="flex-1" onMouseEnter={() => onHover(index)} />
          ))}
        </div>
        {marker && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-zinc-800 ring-2 ring-white dark:bg-white dark:ring-zinc-800"
            style={{ left: `${(marker.x / width) * 100}%`, top: `${(marker.y / height) * 100}%` }}
          />
        )}
      </div>
      <AxisLabels points={points} centered={false} />
    </div>
  );
}
