/**
 * Shared Document/RAG contract types — Sprint 9 (RAG Knowledge Base).
 * Unlike every AI feature before this sprint, Documents are real,
 * persisted CRM records (uploaded once, queried many times) — so these
 * types follow the same `Summary`-for-lists / full-shape-for-detail
 * convention already established for Deal/DealBoardCard, not the
 * ephemeral discriminated-union pattern used for AI-generated content.
 */

export const DOCUMENT_STATUSES = [
  'PENDING',
  'PROCESSING',
  'READY',
  'FAILED',
] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export interface DocumentSummary {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  status: DocumentStatus;
  chunkCount: number;
  errorMessage: string | null;
  uploadedBy: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
}

/** `GET /documents/:id` — includes the full extracted text; list rows (`DocumentSummary`) deliberately don't, to keep `GET /documents` light. */
export interface Document extends DocumentSummary {
  content: string;
}

export interface DocumentChunkPreview {
  id: string;
  chunkIndex: number;
  content: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface DocumentsQueryParams {
  page?: number;
  limit?: number;
  status?: DocumentStatus;
  search?: string;
}

export interface RagQueryInput {
  query: string;
  /** Optional — restrict retrieval to specific documents instead of the whole Organization knowledge base. */
  documentIds?: string[];
}
