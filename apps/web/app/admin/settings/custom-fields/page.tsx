'use client';

import { useEffect, useState } from 'react';
import type {
  CreateCustomFieldInput,
  CustomField,
  CustomFieldEntityType,
  CustomFieldsCatalog,
} from '@agentcrm/types';
import { CUSTOM_FIELD_ENTITY_TYPES } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  createCustomField,
  deleteCustomField,
  getCustomFieldsCatalog,
  listCustomFields,
  ApiError,
} from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CustomFieldForm } from '@/components/custom-fields/custom-field-form';
import { CustomFieldsTable } from '@/components/custom-fields/custom-fields-table';

/**
 * Sprint 17 — Custom Fields & Objects. Same hand-rolled tab-bar pattern
 * Sprint 16's `/admin/import-export` established (no dedicated `Tabs`
 * UI primitive exists in this codebase). This IS the "Developer Mode"
 * surface the brief describes: an Admin defines a field here, and it
 * appears on the Contact/Company/Deal forms and detail pages on the
 * very next page load, no code change or deploy involved.
 */
export default function CustomFieldsPage() {
  const { session } = useAuth();
  const [activeTab, setActiveTab] = useState<CustomFieldEntityType>('CONTACT');
  const [fields, setFields] = useState<CustomField[]>([]);
  const [catalog, setCatalog] = useState<CustomFieldsCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);

  function reload(accessToken: string) {
    listCustomFields(accessToken, { entityType: activeTab, limit: 100 })
      .then((result) => setFields(result.data))
      .catch(() => setFields([]));
  }

  useEffect(() => {
    if (!session) return;
    function run(accessToken: string) {
      reload(accessToken);
    }
    run(session.accessToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, activeTab]);

  useEffect(() => {
    if (!session) return;
    function run(accessToken: string) {
      getCustomFieldsCatalog(accessToken)
        .then(setCatalog)
        .catch(() => undefined);
    }
    run(session.accessToken);
  }, [session]);

  async function handleCreate(input: CreateCustomFieldInput) {
    if (!session) return;
    setError(null);
    try {
      await createCustomField(session.accessToken, input);
      reload(session.accessToken);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Failed to create custom field.';
      setError(message);
      throw new Error(message);
    }
  }

  async function handleDelete(id: string) {
    if (!session || !confirm('Delete this custom field?')) return;
    await deleteCustomField(session.accessToken, id);
    reload(session.accessToken);
  }

  if (!session) {
    return (
      <AppShell>
        <p className="text-sm text-muted-foreground">Loading…</p>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Custom Fields</h1>
          <p className="text-sm text-muted-foreground">
            Add fields to Contacts, Companies, or Deals without any code changes
            — up to 50 fields per entity type, 100 per organization.
          </p>
        </div>

        <div className="flex gap-1 border-b">
          {CUSTOM_FIELD_ENTITY_TYPES.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                'rounded-t-md px-3 py-2 text-sm font-medium transition-colors',
                activeTab === tab
                  ? 'border-b-2 border-primary text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tab} fields
            </button>
          ))}
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {activeTab} custom fields ({fields.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <CustomFieldsTable fields={fields} onDelete={handleDelete} />
          </CardContent>
        </Card>

        {catalog && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Create a custom field</CardTitle>
            </CardHeader>
            <CardContent>
              <CustomFieldForm
                key={activeTab}
                catalog={catalog}
                defaultEntityType={activeTab}
                onCreated={handleCreate}
              />
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
