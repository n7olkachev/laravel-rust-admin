import type { RecordEnvelopeDto, ResourceSchemaDto } from '../../api/types';
import { formatDateTime, humanize, isTimestamp } from '../../format';
import { CellValue } from './CellValue';

function PlainValue({ value }: { value: unknown }) {
  if (value === null || value === undefined || value === '') {
    return <span className="text-zinc-400 dark:text-zinc-500">—</span>;
  }
  if (typeof value === 'boolean') return <>{value ? 'Yes' : 'No'}</>;
  if (isTimestamp(value)) {
    return (
      <time dateTime={value} title={value}>
        {formatDateTime(value)}
      </time>
    );
  }
  if (typeof value === 'object') {
    return (
      <pre className="overflow-x-auto font-mono text-[13px] leading-5 text-zinc-600 dark:text-zinc-300">
        {JSON.stringify(value, null, 2)}
      </pre>
    );
  }
  return <span className="break-words whitespace-pre-wrap">{String(value)}</span>;
}

/**
 * Every value of a record: the table's columns first, rendered as the table renders them, then
 * the fields the table leaves out, such as a post's body.
 */
export function RecordDetails({ resource, record }: { resource: ResourceSchemaDto; record: RecordEnvelopeDto }) {
  // A dotted column, such as `customer.name`, shows part of the `customer` field.
  const root = (path: string | null) => path?.split('.')[0];
  const columns = new Set(resource.columns.map((column) => root(column.name)));
  // A column's description is already shown under that column's value.
  const described = new Set(resource.columns.map((column) => root(column.description_column)));
  // The key of a relationship the table already shows, such as `customer_id` beside `customer`.
  const related = new Set(
    resource.columns.filter((column) => column.name.includes('.')).map((column) => `${root(column.name)}_id`),
  );
  const others = Object.keys(record.data).filter(
    (key) => !columns.has(key) && !described.has(key) && !related.has(key),
  );

  const row = 'grid grid-cols-3 gap-4 py-3 text-sm';
  const term = 'admin-muted';
  const detail = 'col-span-2 min-w-0 text-zinc-800 dark:text-white';

  return (
    <dl className="admin-divider divide-y divide-zinc-800/10 dark:divide-white/10">
      {resource.columns.map((column) => (
        <div key={column.name} className={row}>
          <dt className={term}>{column.label}</dt>
          <dd className={detail}>
            <CellValue column={column} row={record.data} full />
          </dd>
        </div>
      ))}
      {others.map((key) => (
        <div key={key} className={row}>
          <dt className={term}>{humanize(key)}</dt>
          <dd className={detail}>
            <PlainValue value={record.data[key]} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
