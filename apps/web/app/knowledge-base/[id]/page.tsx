'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  Document,
  DocumentChunkPreview,
  DocumentStatus,
} from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  getDocument,
  getDocumentChunks,
  reindexDocument,
  deleteDocument,
  ApiError,
} from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MarkdownContent } from '@/components/activities/markdown-content';

const STATUS_BADGE: Record<
  DocumentStatus,
  { label: string; className?: string }
> = {
  PENDING: { label: 'Pending' },
  PROCESSING: { label: 'Processing' },
  READY: {
    label: 'Ready',
    className: 'border-emerald-500/50 text-emerald-700 dark:text-emerald-400',
  },
  FAILED: {
    label: 'Failed',
    className: 'border-destructive/50 text-destructive',
  },
};

export default function DocumentDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { session } = useAuth();
  const router = useRouter();
  const [document, setDocument] = useState<Document | null>(null);
  const [chunks, setChunks] = useState<DocumentChunkPreview[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isReindexing, setIsReindexing] = useState(false);

  async function reload(accessToken: string) {
    try {
      const [doc, chunkPage] = await Promise.all([
        getDocument(accessToken, id),
        getDocumentChunks(accessToken, id, { page: 1, limit: 50 }),
      ]);
      setDocument(doc);
      setChunks(chunkPage.data);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to load document.',
      );
    }
  }

  useEffect(() => {
    if (!session) return;
    const accessToken = session.accessToken;
    async function run() {
      await reload(accessToken);
    }
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, id]);

  async function handleReindex() {
    if (!session) return;
    setIsReindexing(true);
    setError(null);
    try {
      await reindexDocument(session.accessToken, id);
      await reload(session.accessToken);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to reindex document.',
      );
    } finally {
      setIsReindexing(false);
    }
  }

  async function handleDelete() {
    if (
      !session ||
      !confirm('Delete this document? Its chunks will no longer be searchable.')
    )
      return;
    await deleteDocument(session.accessToken, id);
    router.push('/knowledge-base');
  }

  return (
    <AppShell>
      <div className="flex max-w-2xl flex-col gap-6">
        <Link
          href="/knowledge-base"
          className="text-sm text-muted-foreground hover:underline"
        >
          ← Back to Knowledge Base
        </Link>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {document && (
          <>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-2xl font-bold tracking-tight">
                  {document.title}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Badge
                    variant="outline"
                    className={STATUS_BADGE[document.status].className}
                  >
                    {STATUS_BADGE[document.status].label}
                  </Badge>
                  <Badge variant="secondary">
                    {document.chunkCount} chunks
                  </Badge>
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button
                  variant="outline"
                  disabled={isReindexing}
                  onClick={() => void handleReindex()}
                >
                  {isReindexing ? 'Reindexing…' : 'Reindex'}
                </Button>
                <Button variant="outline" onClick={() => void handleDelete()}>
                  Delete
                </Button>
              </div>
            </div>

            {document.status === 'FAILED' && document.errorMessage && (
              <p className="text-sm text-destructive">
                {document.errorMessage}
              </p>
            )}

            <Card>
              <CardContent className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                <Field label="File name" value={document.fileName} />
                <Field label="Type" value={document.mimeType} />
                <Field label="Uploaded by" value={document.uploadedBy.name} />
                <Field
                  label="Uploaded"
                  value={new Date(document.createdAt).toLocaleString()}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Content</CardTitle>
              </CardHeader>
              <CardContent className="max-h-96 overflow-y-auto text-sm">
                <MarkdownContent content={document.content} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Chunks ({chunks.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {chunks.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    No chunks yet.
                  </p>
                )}
                {chunks.map((chunk) => (
                  <div key={chunk.id} className="rounded-md border p-3 text-sm">
                    <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                      <span>Chunk {chunk.chunkIndex + 1}</span>
                      {chunk.metadata?.sectionTitle ? (
                        <span>{String(chunk.metadata.sectionTitle)}</span>
                      ) : null}
                    </div>
                    <p className="whitespace-pre-wrap text-muted-foreground">
                      {chunk.content}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
