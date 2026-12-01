import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Trash2, TriangleAlert } from 'lucide-react';
import { ApiError, type AdminClient } from '../api/client';
import type { FieldSchemaDto, RecordEnvelopeDto, ResourceSchemaDto } from '../api/types';
import { FormField } from '../components/form/FormField';
import {
  isFieldSubmitted,
  isFieldVisible,
  toFieldValue,
  toSubmittedValue,
  type FormValues,
} from '../components/form/values';
import { ActionModal } from '../components/resource/ActionModal';
import { RecordDetails } from '../components/resource/RecordDetails';
import { Button, buttonClass } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { errorMessage } from '../format';
import { usePanelRefresh } from '../hooks/usePanelRefresh';
import { useToast } from '../hooks/useToast';
import { Link, useRouter } from '../router';

const GRID = { 1: 'sm:grid-cols-1', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3' } as const;

function gridOf(columns: number): string {
  return GRID[Math.min(Math.max(columns, 1), 3) as 1 | 2 | 3];
}

function valuesFor(fields: FieldSchemaDto[], record: RecordEnvelopeDto | null): FormValues {
  const values: FormValues = {};
  for (const field of fields) {
    values[field.name] = toFieldValue(field, record ? record.data[field.name] : field.default_value);
  }
  return values;
}

/**
 * One record. Without a `recordId` it's the form for a new record. With one, it's the record's
 * edit form, or its details when the user may not edit it.
 */
export function ResourceRecordPage({
  client,
  resource,
  recordId,
}: {
  client: AdminClient;
  resource: ResourceSchemaDto;
  recordId: string | null;
}) {
  const { navigate } = useRouter();
  const { notify } = useToast();
  const refreshPanel = usePanelRefresh();
  const creating = recordId === null;
  const listPath = `/resources/${resource.slug}`;

  const sections = useMemo(
    () =>
      resource.form_sections
        .map((section) => ({ ...section, fields: section.fields.filter((field) => isFieldVisible(field, creating)) }))
        .filter((section) => section.fields.length > 0),
    [resource.form_sections, creating],
  );
  const fields = useMemo(() => sections.flatMap((section) => section.fields), [sections]);

  const [record, setRecord] = useState<RecordEnvelopeDto | null>(null);
  const [failure, setFailure] = useState<ApiError | Error | null>(null);
  const [values, setValues] = useState<FormValues>(() => valuesFor(fields, null));
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState<'save' | 'another' | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (recordId === null) return;
    let stale = false;
    client
      .getRecord(resource.slug, recordId)
      .then((response) => {
        if (stale) return;
        setRecord(response.record);
        setValues(valuesFor(fields, response.record));
      })
      .catch((error: unknown) => {
        if (!stale) setFailure(error instanceof Error ? error : new Error(errorMessage(error)));
      });
    return () => {
      stale = true;
    };
    // The fields only change with the resource, which remounts this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, resource.slug, recordId]);

  const title = creating
    ? `New ${resource.label.toLowerCase()}`
    : (record?.title ?? (record ? `${resource.label} ${record.key}` : null));

  const breadcrumbs = (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm">
      <Link to={listPath} className="admin-focus admin-muted rounded-sm hover:text-zinc-800 dark:hover:text-white">
        {resource.plural_label}
      </Link>
      <ChevronRight className="size-3.5 text-zinc-400" aria-hidden="true" />
      <span className="min-w-0 truncate text-zinc-800 dark:text-white" aria-current="page">
        {title ?? <Skeleton className="h-4 w-32" />}
      </span>
    </nav>
  );

  if (failure) {
    const missing = failure instanceof ApiError && failure.status === 404;
    return (
      <div>
        {breadcrumbs}
        <div className="admin-card mt-6 flex flex-col items-center gap-3 px-6 py-12 text-center">
          <p className="text-sm font-medium text-zinc-800 dark:text-white">
            {missing
              ? `This ${resource.label.toLowerCase()} doesn’t exist`
              : `Couldn’t load this ${resource.label.toLowerCase()}`}
          </p>
          <p className="admin-muted max-w-md text-sm">{missing ? 'It may have been deleted.' : failure.message}</p>
          <Link to={listPath} className={buttonClass('outline', 'sm')}>
            Back to {resource.plural_label.toLowerCase()}
          </Link>
        </div>
      </div>
    );
  }

  if (!creating && !record) {
    return (
      <div>
        {breadcrumbs}
        <Skeleton className="mt-4 h-8 w-64" />
        <div className="admin-card mt-6 flex max-w-3xl flex-col gap-5 p-6">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-24" />
        </div>
      </div>
    );
  }

  const editable = creating ? resource.permissions.create : Boolean(record?.can_edit) && fields.length > 0;

  const remove = async () => {
    if (!record) return;
    setDeleting(true);
    try {
      const result = await client.deleteRecord(resource.slug, record.key);
      notify(result.message, 'success');
      navigate(listPath);
    } catch (error) {
      notify(errorMessage(error), 'error');
      setDeleting(false);
      setConfirmingDelete(false);
    }
  };

  const save = async (another: boolean) => {
    const payload: Record<string, unknown> = {};
    const problems: Record<string, string[]> = {};

    for (const field of fields) {
      if (!isFieldSubmitted(field)) continue;
      const value = values[field.name] ?? toFieldValue(field, null);
      // An empty password on an existing record means "keep the current one".
      if (!creating && field.kind === 'password' && value === '') continue;

      const submitted = toSubmittedValue(field, value);
      if (submitted.ok) payload[field.name] = submitted.value;
      else problems[field.name] = [submitted.error];
    }

    if (Object.keys(problems).length > 0) {
      showErrors(problems);
      return;
    }

    setSaving(another ? 'another' : 'save');
    try {
      const response = creating
        ? await client.createRecord(resource.slug, payload)
        : await client.updateRecord(resource.slug, record!.key, payload);

      notify(response.message ?? 'Saved.', 'success');
      setErrors({});
      refreshPanel();

      if (!creating) {
        setRecord(response.record);
        setValues(valuesFor(fields, response.record));
      } else if (another) {
        setValues(valuesFor(fields, null));
        window.scrollTo(0, 0);
        document.getElementById(`field-${fields[0]?.name}`)?.focus();
      } else {
        navigate(listPath);
      }
    } catch (error) {
      if (error instanceof ApiError && error.validationErrors) showErrors(error.validationErrors);
      else notify(errorMessage(error), 'error');
    } finally {
      setSaving(null);
    }
  };

  const showErrors = (problems: Record<string, string[]>) => {
    setErrors(problems);
    const first = fields.find((field) => problems[field.name]);
    if (first) document.getElementById(`field-${first.name}`)?.focus();
  };

  // Messages for input the form has no field for, which would otherwise never be seen.
  const known = new Set(fields.map((field) => field.name));
  const otherErrors = Object.entries(errors)
    .filter(([name]) => !known.has(name))
    .flatMap(([, messages]) => messages);

  return (
    <div>
      {breadcrumbs}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
        <h1 className="min-w-0 truncate text-2xl font-medium text-zinc-800 dark:text-white">{title}</h1>
        {record?.can_delete && (
          <Button
            variant="ghost"
            onClick={() => setConfirmingDelete(true)}
            className="!text-red-600 dark:!text-red-400"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Delete
          </Button>
        )}
      </div>

      {!editable && record ? (
        <div className="admin-card mt-6 max-w-3xl px-6 py-3">
          <RecordDetails resource={resource} record={record} />
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 items-start gap-6 2xl:grid-cols-[minmax(0,48rem)_minmax(0,1fr)]">
          <form
            noValidate
            className="flex max-w-3xl flex-col gap-6"
            onSubmit={(e) => {
              e.preventDefault();
              void save(false);
            }}
          >
            {otherErrors.length > 0 && (
              <div
                role="alert"
                className="flex gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-200"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <ul className="flex flex-col gap-1">
                  {otherErrors.map((message, index) => (
                    <li key={index}>{message}</li>
                  ))}
                </ul>
              </div>
            )}

            {sections.map((section, index) => (
              <section key={section.title ?? index} className="admin-card p-6">
                {section.title && (
                  <header className="mb-6">
                    <h2 className="admin-heading text-base">{section.title}</h2>
                    {section.description && <p className="admin-muted mt-1 text-sm">{section.description}</p>}
                  </header>
                )}
                <div className={`grid grid-cols-1 gap-x-6 gap-y-6 ${gridOf(section.columns)}`}>
                  {section.fields.map((field) => (
                    <div key={field.name} className={field.column_span > 1 ? 'sm:col-span-full' : undefined}>
                      <FormField
                        field={field}
                        value={values[field.name] ?? toFieldValue(field, null)}
                        errors={errors[field.name]}
                        onChange={(next) => {
                          setValues((current) => ({ ...current, [field.name]: next }));
                          // The message described the old value, so it goes once the value changes.
                          if (errors[field.name]) {
                            setErrors(({ [field.name]: _fixed, ...rest }) => rest);
                          }
                        }}
                      />
                    </div>
                  ))}
                </div>
              </section>
            ))}

            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" variant="primary" size="md" loading={saving === 'save'} disabled={saving !== null}>
                {creating ? `Create ${resource.label.toLowerCase()}` : 'Save changes'}
              </Button>
              {creating && (
                <Button
                  size="md"
                  loading={saving === 'another'}
                  disabled={saving !== null}
                  onClick={() => void save(true)}
                >
                  Create and add another
                </Button>
              )}
              <Link to={listPath} className={buttonClass('ghost', 'md')}>
                Cancel
              </Link>
            </div>
          </form>

          {/* The whole record, for what the form doesn't edit, such as an order's customer. */}
          {record && (
            <aside aria-label={`${resource.label} details`} className="admin-card max-w-3xl px-6 py-3">
              <RecordDetails resource={resource} record={record} />
            </aside>
          )}
        </div>
      )}

      <ActionModal
        action={
          confirmingDelete && record
            ? {
                name: 'delete',
                label: 'Delete',
                icon: 'trash',
                destructive: true,
                fields: [],
                confirmation: {
                  title: `Delete ${resource.label.toLowerCase()}?`,
                  description: `${record.title ? `“${record.title}”` : `${resource.label} ${record.key}`} will be permanently deleted. This can't be undone.`,
                  confirm_label: 'Delete',
                },
              }
            : null
        }
        summary=""
        busy={deleting}
        onClose={() => setConfirmingDelete(false)}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
