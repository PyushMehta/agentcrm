'use client';

import { useEffect, useState } from 'react';
import type { CustomField, CustomFieldEntityType } from '@agentcrm/types';
import { listActiveCustomFields } from '@/lib/api-client';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

/**
 * Read-only custom field values for one Contact/Company/Deal detail
 * page. Renders one row per ACTIVE definition that has a value on this
 * record — deliberately keyed off the live definition list, not off
 * `entity.customFields`'s own keys, so a soft-deleted definition's
 * orphaned value is silently skipped (per the brief's "preserve the
 * value in the database but don't render it in the UI") rather than
 * showing a label-less raw JSON key.
 */
export function CustomFieldsDisplay({
  accessToken,
  entityType,
  customFields,
}: {
  accessToken: string;
  entityType: CustomFieldEntityType;
  customFields: Record<string, unknown> | null;
}) {
  const [fields, setFields] = useState<CustomField[]>([]);

  useEffect(() => {
    let cancelled = false;
    listActiveCustomFields(accessToken, entityType)
      .then((result) => {
        if (!cancelled) setFields(result);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [accessToken, entityType]);

  const populated = fields.filter(
    (field) =>
      customFields?.[field.name] !== undefined &&
      customFields[field.name] !== null &&
      customFields[field.name] !== '',
  );

  if (populated.length === 0) return null;

  return (
    <Card>
      <CardContent className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
        {populated.map((field) => (
          <div key={field.id}>
            <dt className="text-muted-foreground">{field.label}</dt>
            <dd>{formatValue(field, customFields?.[field.name])}</dd>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function formatValue(field: CustomField, value: unknown): React.ReactNode {
  if (field.type === 'CHECKBOX') {
    return (
      <Badge variant={value ? 'default' : 'outline'}>
        {value ? 'Yes' : 'No'}
      </Badge>
    );
  }
  if (field.type === 'DATE' && typeof value === 'string') {
    return new Date(value).toLocaleDateString();
  }
  if (field.type === 'URL' && typeof value === 'string') {
    return (
      <a
        href={value}
        target="_blank"
        rel="noreferrer"
        className="text-primary hover:underline"
      >
        {value}
      </a>
    );
  }
  return String(value);
}
