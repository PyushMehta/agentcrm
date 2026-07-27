'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Contact } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  getContact,
  deleteContact,
  getContactTimeline,
  getContactSummary,
  getContactFollowUpEmail,
  getContactEmailHistory,
  ApiError,
} from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { EntityTimeline } from '@/components/activities/entity-timeline';
import { AiSummaryCard } from '@/components/ai/ai-summary-card';
import { AiAssistantCard } from '@/components/ai/ai-assistant-card';
import { EmailDraftContent } from '@/components/ai/email-draft-content';
import { EmailHistoryCard } from '@/components/email/email-history-card';
import { LeadScoringCard } from '@/components/leads/lead-scoring-card';
import { ConvertLeadModal } from '@/components/leads/convert-lead-modal';
import { CustomFieldsDisplay } from '@/components/custom-fields/custom-fields-display';
import { DuplicateScannerModal } from '@/components/duplicates/duplicate-scanner-modal';
import { Mail } from 'lucide-react';

export default function ViewContactPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { session } = useAuth();
  const router = useRouter();
  const [contact, setContact] = useState<Contact | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isConvertOpen, setIsConvertOpen] = useState(false);
  const [isDuplicatesOpen, setIsDuplicatesOpen] = useState(false);

  useEffect(() => {
    if (!session) return;
    getContact(session.accessToken, id)
      .then(setContact)
      .catch((err) =>
        setError(
          err instanceof ApiError ? err.message : 'Failed to load contact.',
        ),
      );
  }, [session, id]);

  function refetchContact() {
    if (!session) return;
    void getContact(session.accessToken, id).then(setContact);
  }

  async function handleDelete() {
    if (!session || !confirm('Delete this contact?')) return;
    await deleteContact(session.accessToken, id);
    router.push('/contacts');
  }

  return (
    <AppShell>
      <div className="flex max-w-2xl flex-col gap-6">
        <Link
          href="/contacts"
          className="text-sm text-muted-foreground hover:underline"
        >
          ← Back to contacts
        </Link>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {contact && (
          <>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">
                  {contact.firstName} {contact.lastName}
                </h1>
                {contact.jobTitle && (
                  <p className="text-sm text-muted-foreground">
                    {contact.jobTitle}
                    {contact.company ? ` at ${contact.company.name}` : ''}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge variant="secondary">{contact.status}</Badge>
                  {contact.tags.map((tag) => (
                    <Badge key={tag} variant="outline">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                {contact.status === 'LEAD' && (
                  <Button onClick={() => setIsConvertOpen(true)}>
                    Convert to Active
                  </Button>
                )}
                <Link href={`/activities/new?contactId=${contact.id}`}>
                  <Button variant="outline">Log activity</Button>
                </Link>
                <Button
                  variant="outline"
                  onClick={() => setIsDuplicatesOpen(true)}
                >
                  Check for duplicates
                </Button>
                <Link href={`/contacts/${contact.id}/edit`}>
                  <Button variant="outline">Edit</Button>
                </Link>
                <Button variant="outline" onClick={() => void handleDelete()}>
                  Delete
                </Button>
              </div>
            </div>

            <Card>
              <CardContent className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                <Field label="Email" value={contact.email} />
                <Field label="Phone" value={contact.phone} />
                <Field
                  label="Company"
                  value={
                    contact.company ? (
                      <Link
                        href={`/companies/${contact.company.id}`}
                        className="hover:underline"
                      >
                        {contact.company.name}
                      </Link>
                    ) : null
                  }
                />
                <Field label="Source" value={contact.source} />
                <Field label="Website" value={contact.website} />
                <Field label="LinkedIn" value={contact.linkedin} />
                <Field label="Timezone" value={contact.timezone} />
                <Field label="Created by" value={contact.createdBy.name} />
                <Field
                  label="Created"
                  value={new Date(contact.createdAt).toLocaleString()}
                />
              </CardContent>
              {contact.notes && (
                <CardContent className="border-t pt-4 text-sm">
                  <p className="mb-1 font-medium text-muted-foreground">
                    Notes
                  </p>
                  <p className="whitespace-pre-wrap">{contact.notes}</p>
                </CardContent>
              )}
            </Card>

            {session && (
              <CustomFieldsDisplay
                accessToken={session.accessToken}
                entityType="CONTACT"
                customFields={contact.customFields}
              />
            )}

            {session && contact.status === 'LEAD' && (
              <LeadScoringCard
                accessToken={session.accessToken}
                contactId={id}
                currentScore={contact.leadScore}
                onScoreSaved={refetchContact}
              />
            )}

            {session && (
              <AiSummaryCard
                accessToken={session.accessToken}
                entityId={id}
                fetchSummary={getContactSummary}
              />
            )}

            {session && (
              <AiAssistantCard
                accessToken={session.accessToken}
                entityId={id}
                title="Draft Follow-up Email"
                icon={Mail}
                fetchResult={getContactFollowUpEmail}
                renderResult={(result) => <EmailDraftContent result={result} />}
              />
            )}

            {session && (
              <EmailHistoryCard
                fetchHistory={() =>
                  getContactEmailHistory(session.accessToken, id)
                }
              />
            )}

            {session && (
              <EntityTimeline
                accessToken={session.accessToken}
                fetchTimeline={(page) =>
                  getContactTimeline(session.accessToken, id, {
                    page,
                    limit: 10,
                  })
                }
                logActivityHref={`/activities/new?contactId=${id}`}
              />
            )}

            {session && contact.status === 'LEAD' && (
              <ConvertLeadModal
                open={isConvertOpen}
                onOpenChange={setIsConvertOpen}
                accessToken={session.accessToken}
                lead={contact}
                onConverted={refetchContact}
              />
            )}

            {session && (
              <DuplicateScannerModal
                open={isDuplicatesOpen}
                onOpenChange={setIsDuplicatesOpen}
                accessToken={session.accessToken}
                fixedEntityType="CONTACT"
                recordId={contact.id}
              />
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value ?? '—'}</dd>
    </div>
  );
}
