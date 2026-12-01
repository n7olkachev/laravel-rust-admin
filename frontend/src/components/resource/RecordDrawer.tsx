import { Pencil, Trash2 } from 'lucide-react';
import type { ActionSchemaDto, RecordEnvelopeDto, ResourceSchemaDto } from '../../api/types';
import { actionsFor } from '../../format';
import { Link } from '../../router';
import { Button, buttonClass } from '../ui/Button';
import { AdminIcon } from '../ui/Icon';
import { Drawer } from '../ui/Modal';
import { RecordDetails } from './RecordDetails';

/** A record's details beside the table, with the actions the user may take on it. */
export function RecordDrawer({
  resource,
  record,
  onClose,
  onDelete,
  onRunAction,
}: {
  resource: ResourceSchemaDto;
  record: RecordEnvelopeDto | null;
  onClose: () => void;
  onDelete: (record: RecordEnvelopeDto) => void;
  onRunAction: (action: ActionSchemaDto, record: RecordEnvelopeDto) => void;
}) {
  if (!record) return null;

  const actions = actionsFor(resource.row_actions, record);
  const hasActions = actions.length > 0 || record.can_delete;

  return (
    <Drawer
      open
      onClose={onClose}
      title={record.title ?? `${resource.label} ${record.key}`}
      subtitle={resource.label}
      headerActions={
        record.can_edit ? (
          <Link
            to={`/resources/${resource.slug}/${encodeURIComponent(record.key)}`}
            className={buttonClass('outline', 'sm')}
          >
            <Pencil className="size-3.5" aria-hidden="true" />
            Edit
          </Link>
        ) : undefined
      }
    >
      <RecordDetails resource={resource} record={record} />

      {hasActions && (
        <div className="admin-divider mt-6 flex flex-wrap gap-2 border-t pt-6">
          {actions.map((action) => (
            <Button
              key={action.name}
              onClick={() => onRunAction(action, record)}
              // Red text marks a destructive action. The solid red button is kept for the
              // confirmation, where the action really happens.
              className={action.destructive ? '!text-red-600 dark:!text-red-400' : ''}
            >
              {action.icon && <AdminIcon name={action.icon} className="size-4" />}
              {action.label}
            </Button>
          ))}
          {record.can_delete && (
            <Button variant="ghost" onClick={() => onDelete(record)} className="!text-red-600 dark:!text-red-400">
              <Trash2 className="size-4" aria-hidden="true" />
              Delete
            </Button>
          )}
        </div>
      )}
    </Drawer>
  );
}
