'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { AiEmailDraftSuccess } from '@agentcrm/types';
import { Button } from '@/components/ui/button';

/**
 * `renderResult` body for the one Sprint 8 endpoint that drafts prose
 * instead of a recommendation. Copy-to-clipboard only, no send action —
 * per docs/01_PRD.md FR-8/FR-15, an AI-drafted email is a draft a human
 * reviews and sends themselves; this app has no email-sending feature
 * at all, so there is nothing to wire a "Send" button to even if one
 * were tempting to add.
 */
export function EmailDraftContent({ result }: { result: AiEmailDraftSuccess }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard.writeText(
      `Subject: ${result.subject}\n\n${result.body}`,
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <>
      <div>
        <p className="text-xs font-medium text-muted-foreground">Subject</p>
        <p className="mt-1 text-sm font-medium">{result.subject}</p>
      </div>
      <div>
        <p className="text-xs font-medium text-muted-foreground">Body</p>
        <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">
          {result.body}
        </p>
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={() => void handleCopy()}
        className="self-start"
      >
        {copied ? (
          <>
            <Check className="mr-1.5 h-3.5 w-3.5" />
            Copied
          </>
        ) : (
          <>
            <Copy className="mr-1.5 h-3.5 w-3.5" />
            Copy to clipboard
          </>
        )}
      </Button>
      <p className="text-xs text-muted-foreground">
        Generated {new Date(result.generatedAt).toLocaleString()} ·{' '}
        {result.model} · Draft only — review before sending.
      </p>
    </>
  );
}
