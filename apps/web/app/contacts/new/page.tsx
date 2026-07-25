'use client';

import { Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import type { CreateContactInput } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { createContact } from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { ContactForm } from '@/components/contacts/contact-form';

// useSearchParams() opts the tree it's called in out of static rendering
// unless wrapped in Suspense — this is a Next.js App Router requirement
// (https://nextjs.org/docs/messages/missing-suspense-with-csr-bailout),
// not optional. The wrapper below is what makes `next build` succeed.
export default function NewContactPage() {
  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-bold tracking-tight">New contact</h1>
        <Suspense fallback={null}>
          <NewContactForm />
        </Suspense>
      </div>
    </AppShell>
  );
}

function NewContactForm() {
  const { session } = useAuth();
  const router = useRouter();
  // Populated when arriving via the "Add contact" quick action on a
  // Company's details page (see app/companies/[id]/page.tsx).
  const companyId = useSearchParams().get('companyId') ?? undefined;

  async function handleSubmit(input: CreateContactInput) {
    if (!session) return;
    const contact = await createContact(session.accessToken, input);
    router.push(`/contacts/${contact.id}`);
  }

  if (!session) return null;

  return (
    <ContactForm
      accessToken={session.accessToken}
      initialValues={companyId ? { companyId } : undefined}
      onSubmit={handleSubmit}
      submitLabel="Create contact"
    />
  );
}
