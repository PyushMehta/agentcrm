'use client';

import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Contact, CreateContactInput } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { getContact, updateContact, ApiError } from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import {
  ContactForm,
  type ContactFormValues,
} from '@/components/contacts/contact-form';

function toFormValues(contact: Contact): Partial<ContactFormValues> {
  return {
    firstName: contact.firstName,
    lastName: contact.lastName,
    email: contact.email ?? '',
    phone: contact.phone ?? '',
    companyId: contact.companyId ?? '',
    jobTitle: contact.jobTitle ?? '',
    status: contact.status,
    source: contact.source ?? '',
    notes: contact.notes ?? '',
    website: contact.website ?? '',
    linkedin: contact.linkedin ?? '',
    timezone: contact.timezone ?? '',
    tags: contact.tags.join(', '),
    customFields: contact.customFields ?? {},
  };
}

export default function EditContactPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { session } = useAuth();
  const router = useRouter();
  const [contact, setContact] = useState<Contact | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  async function handleSubmit(input: CreateContactInput) {
    if (!session) return;
    await updateContact(session.accessToken, id, input);
    router.push(`/contacts/${id}`);
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-bold tracking-tight">Edit contact</h1>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {contact && session && (
          <ContactForm
            accessToken={session.accessToken}
            initialValues={toFormValues(contact)}
            onSubmit={handleSubmit}
            submitLabel="Save changes"
          />
        )}
      </div>
    </AppShell>
  );
}
