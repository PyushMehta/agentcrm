'use client';

import type { CustomField } from '@agentcrm/types';
import { Badge } from '@/components/ui/badge';
import { DataTable, type DataTableColumn } from '@/components/data-table';

export function CustomFieldsTable({
  fields,
  onDelete,
}: {
  fields: CustomField[];
  onDelete: (id: string) => void;
}) {
  const columns: DataTableColumn<CustomField>[] = [
    {
      key: 'label',
      header: 'Label',
      render: (field) => (
        <div>
          <p className="font-medium">{field.label}</p>
          <p className="text-xs text-muted-foreground">{field.name}</p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: (field) => <Badge variant="outline">{field.type}</Badge>,
    },
    {
      key: 'entityType',
      header: 'Applies to',
      render: (field) => <Badge variant="secondary">{field.entityType}</Badge>,
    },
    {
      key: 'required',
      header: 'Required',
      render: (field) => (field.required ? 'Yes' : 'No'),
    },
    {
      key: 'actions',
      header: '',
      render: (field) => (
        <button
          onClick={() => onDelete(field.id)}
          className="text-xs text-destructive hover:underline"
        >
          Delete
        </button>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={fields}
      getRowKey={(field) => field.id}
      emptyMessage="No custom fields for this entity type yet."
    />
  );
}
