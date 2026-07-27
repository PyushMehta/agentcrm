'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Company, Contact } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  getCompany,
  getCompanyContacts,
  getCompanyTimeline,
  getCompanySummary,
  getCompanyEmailHistory,
  deleteCompany,
  ApiError,
} from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type DataTableColumn } from '@/components/data-table';
import { EntityTimeline } from '@/components/activities/entity-timeline';
import { AiSummaryCard } from '@/components/ai/ai-summary-card';
import { AiRagPanel } from '@/components/rag/ai-rag-panel';
import { EmailHistoryCard } from '@/components/email/email-history-card';
import { CustomFieldsDisplay } from '@/components/custom-fields/custom-fields-display';
import { DuplicateScannerModal } from '@/components/duplicates/duplicate-scanner-modal';

export default function CompanyDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { session } = useAuth();
  const router = useRouter();
  const [company, setCompany] = useState<Company | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isDuplicatesOpen, setIsDuplicatesOpen] = useState(false);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    async function run(accessToken: string) {
      try {
        const [companyResult, contactsResult] = await Promise.all([
          getCompany(accessToken, id),
          getCompanyContacts(accessToken, id, { limit: 20 }),
        ]);
        if (cancelled) return;
        setCompany(companyResult);
        setContacts(contactsResult.data);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof ApiError ? err.message : 'Failed to load company.',
        );
      }
    }

    void run(session.accessToken);
    return () => {
      cancelled = true;
    };
  }, [session, id]);

  async function handleDelete() {
    if (!session || !confirm('Delete this company?')) return;
    await deleteCompany(session.accessToken, id);
    router.push('/companies');
  }

  const contactColumns: DataTableColumn<Contact>[] = [
    {
      key: 'name',
      header: 'Name',
      render: (contact) => (
        <Link
          href={`/contacts/${contact.id}`}
          className="font-medium hover:underline"
        >
          {contact.firstName} {contact.lastName}
        </Link>
      ),
    },
    { key: 'email', header: 'Email', render: (c) => c.email ?? '—' },
    { key: 'jobTitle', header: 'Job title', render: (c) => c.jobTitle ?? '—' },
    {
      key: 'status',
      header: 'Status',
      render: (c) => <Badge variant="secondary">{c.status}</Badge>,
    },
  ];

  return (
    <AppShell>
      <div className="flex max-w-4xl flex-col gap-6">
        <Link
          href="/companies"
          className="text-sm text-muted-foreground hover:underline"
        >
          ← Back to companies
        </Link>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {company && (
          <>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">
                  {company.name}
                </h1>
                {company.domain && (
                  <a
                    href={company.website ?? `https://${company.domain}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-muted-foreground hover:underline"
                  >
                    {company.domain}
                  </a>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {company.industry && (
                    <Badge variant="secondary">{company.industry}</Badge>
                  )}
                  {company.tags.map((tag) => (
                    <Badge key={tag} variant="outline">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </div>

              {/* Quick actions */}
              <div className="flex shrink-0 gap-2">
                <Link href={`/contacts/new?companyId=${company.id}`}>
                  <Button variant="outline">Add contact</Button>
                </Link>
                <Link href={`/activities/new?companyId=${company.id}`}>
                  <Button variant="outline">Log activity</Button>
                </Link>
                <Button
                  variant="outline"
                  onClick={() => setIsDuplicatesOpen(true)}
                >
                  Check for duplicates
                </Button>
                <Link href={`/companies/${company.id}/edit`}>
                  <Button variant="outline">Edit</Button>
                </Link>
                <Button variant="outline" onClick={() => void handleDelete()}>
                  Delete
                </Button>
              </div>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Company information</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
                <InfoField label="Legal name" value={company.legalName} />
                <InfoField
                  label="Employees"
                  value={company.employeeCount?.toLocaleString()}
                />
                <InfoField
                  label="Annual revenue"
                  value={
                    company.annualRevenue
                      ? `$${Number(company.annualRevenue).toLocaleString()}`
                      : null
                  }
                />
                <InfoField label="Email" value={company.email} />
                <InfoField label="Phone" value={company.phone} />
                <InfoField label="LinkedIn" value={company.linkedin} />
                <InfoField label="Twitter / X" value={company.twitter} />
                <InfoField
                  label="Address"
                  value={
                    [
                      company.addressLine1,
                      company.city,
                      company.state,
                      company.country,
                    ]
                      .filter(Boolean)
                      .join(', ') || null
                  }
                />
                <InfoField label="Timezone" value={company.timezone} />
                <InfoField label="Created by" value={company.createdBy.name} />
                <InfoField
                  label="Created"
                  value={new Date(company.createdAt).toLocaleDateString()}
                />
              </CardContent>
              {company.description && (
                <CardContent className="border-t pt-4 text-sm">
                  <p className="mb-1 font-medium text-muted-foreground">
                    Description
                  </p>
                  <p>{company.description}</p>
                </CardContent>
              )}
              {company.notes && (
                <CardContent className="border-t pt-4 text-sm">
                  <p className="mb-1 font-medium text-muted-foreground">
                    Notes
                  </p>
                  <p className="whitespace-pre-wrap">{company.notes}</p>
                </CardContent>
              )}
            </Card>

            {session && (
              <CustomFieldsDisplay
                accessToken={session.accessToken}
                entityType="COMPANY"
                customFields={company.customFields}
              />
            )}

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Contacts{' '}
                  <span className="text-muted-foreground">
                    ({company.contactCount})
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DataTable
                  columns={contactColumns}
                  data={contacts}
                  getRowKey={(c) => c.id}
                  emptyMessage="No contacts at this company yet."
                />
              </CardContent>
            </Card>

            {session && (
              <AiSummaryCard
                accessToken={session.accessToken}
                entityId={id}
                fetchSummary={getCompanySummary}
              />
            )}

            {session && (
              <AiRagPanel accessToken={session.accessToken} compact />
            )}

            {session && (
              <EmailHistoryCard
                fetchHistory={() =>
                  getCompanyEmailHistory(session.accessToken, id)
                }
              />
            )}

            {session && (
              <EntityTimeline
                accessToken={session.accessToken}
                fetchTimeline={(page) =>
                  getCompanyTimeline(session.accessToken, id, {
                    page,
                    limit: 10,
                  })
                }
                logActivityHref={`/activities/new?companyId=${id}`}
              />
            )}

            {session && (
              <DuplicateScannerModal
                open={isDuplicatesOpen}
                onOpenChange={setIsDuplicatesOpen}
                accessToken={session.accessToken}
                fixedEntityType="COMPANY"
                recordId={company.id}
              />
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

function InfoField({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value || '—'}</dd>
    </div>
  );
}
