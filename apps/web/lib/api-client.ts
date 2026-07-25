import type {
  Activity,
  ActivitiesQueryParams,
  AiEmailDraftResponse,
  AiHealthResponse,
  AiRagAnswerResponse,
  AiRagSource,
  AiRecommendationResponse,
  AiSummaryResponse,
  BoardQueryParams,
  Company,
  CompaniesQueryParams,
  Contact,
  ContactsQueryParams,
  CreateActivityInput,
  CreateCompanyInput,
  CreateContactInput,
  CreateDealInput,
  CreatePipelineInput,
  CreateStageInput,
  Deal,
  DealsQueryParams,
  Document,
  DocumentChunkPreview,
  DocumentsQueryParams,
  DocumentSummary,
  MoveDealInput,
  OrganizationMember,
  PaginatedResult,
  Pipeline,
  PipelineBoard,
  PipelinesQueryParams,
  PipelineStage,
  RagQueryInput,
  TimelineQueryParams,
  UpdateActivityInput,
  UpdateCompanyInput,
  UpdateContactInput,
  UpdateDealInput,
  UpdatePipelineInput,
  UpdateStageInput,
} from '@agentcrm/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface AuthUser {
  id: string;
  email: string;
  name: string;
  emailVerifiedAt: string | null;
  createdAt: string;
}

interface AuthOrganization {
  id: string;
  name: string;
  slug: string;
}

export interface AuthSession {
  accessToken: string;
  user: AuthUser;
  organization: AuthOrganization;
  role: string;
}

/**
 * Thin fetch wrapper shared by every API call in this app. Always sends
 * `credentials: 'include'` so the httpOnly refresh-token cookie set by
 * apps/api travels with same-origin-policy-permitting cross-origin
 * requests (see docs/AUTHENTICATION.md §18 and apps/api's CORS config) —
 * the access token itself is passed explicitly per call, never persisted
 * by this client (see AuthProvider — it's held in memory only).
 */
async function apiFetch<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    accessToken?: string | null;
  } = {},
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.accessToken
        ? { Authorization: `Bearer ${options.accessToken}` }
        : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'message' in payload
        ? extractMessage((payload as { message: unknown }).message)
        : `Request failed with status ${response.status}`;
    throw new ApiError(response.status, message);
  }

  return payload as T;
}

function extractMessage(message: unknown): string {
  if (Array.isArray(message)) {
    return message.join(' ');
  }
  return typeof message === 'string' ? message : 'Request failed.';
}

// --- Auth -------------------------------------------------------------

export function registerAccount(input: {
  organizationName: string;
  name: string;
  email: string;
  password: string;
}): Promise<AuthSession> {
  return apiFetch<AuthSession>('/auth/register', {
    method: 'POST',
    body: input,
  });
}

export function login(input: {
  email: string;
  password: string;
}): Promise<AuthSession> {
  return apiFetch<AuthSession>('/auth/login', { method: 'POST', body: input });
}

export function refreshSession(): Promise<AuthSession> {
  return apiFetch<AuthSession>('/auth/refresh', { method: 'POST' });
}

export function logout(): Promise<void> {
  return apiFetch<void>('/auth/logout', { method: 'POST' });
}

// --- Contacts -----------------------------------------------------------

function buildQueryString(params: ContactsQueryParams): string {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.search) search.set('search', params.search);
  if (params.status) search.set('status', params.status);
  if (params.source) search.set('source', params.source);
  if (params.tags && params.tags.length > 0)
    search.set('tags', params.tags.join(','));
  if (params.sortBy) search.set('sortBy', params.sortBy);
  if (params.sortOrder) search.set('sortOrder', params.sortOrder);
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function listContacts(
  accessToken: string,
  params: ContactsQueryParams,
): Promise<PaginatedResult<Contact>> {
  return apiFetch(`/contacts${buildQueryString(params)}`, { accessToken });
}

export function getContact(accessToken: string, id: string): Promise<Contact> {
  return apiFetch(`/contacts/${id}`, { accessToken });
}

export function createContact(
  accessToken: string,
  input: CreateContactInput,
): Promise<Contact> {
  return apiFetch('/contacts', { method: 'POST', body: input, accessToken });
}

export function updateContact(
  accessToken: string,
  id: string,
  input: UpdateContactInput,
): Promise<Contact> {
  return apiFetch(`/contacts/${id}`, {
    method: 'PATCH',
    body: input,
    accessToken,
  });
}

export function deleteContact(accessToken: string, id: string): Promise<void> {
  return apiFetch(`/contacts/${id}`, { method: 'DELETE', accessToken });
}

// --- Companies ------------------------------------------------------------

function buildCompaniesQueryString(params: CompaniesQueryParams): string {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.search) search.set('search', params.search);
  if (params.industry) search.set('industry', params.industry);
  if (params.country) search.set('country', params.country);
  if (params.employeeCountMin !== undefined)
    search.set('employeeCountMin', String(params.employeeCountMin));
  if (params.employeeCountMax !== undefined)
    search.set('employeeCountMax', String(params.employeeCountMax));
  if (params.sortBy) search.set('sortBy', params.sortBy);
  if (params.sortOrder) search.set('sortOrder', params.sortOrder);
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function listCompanies(
  accessToken: string,
  params: CompaniesQueryParams,
): Promise<PaginatedResult<Company>> {
  return apiFetch(`/companies${buildCompaniesQueryString(params)}`, {
    accessToken,
  });
}

export function getCompany(accessToken: string, id: string): Promise<Company> {
  return apiFetch(`/companies/${id}`, { accessToken });
}

export function createCompany(
  accessToken: string,
  input: CreateCompanyInput,
): Promise<Company> {
  return apiFetch('/companies', { method: 'POST', body: input, accessToken });
}

export function updateCompany(
  accessToken: string,
  id: string,
  input: UpdateCompanyInput,
): Promise<Company> {
  return apiFetch(`/companies/${id}`, {
    method: 'PATCH',
    body: input,
    accessToken,
  });
}

export function deleteCompany(accessToken: string, id: string): Promise<void> {
  return apiFetch(`/companies/${id}`, { method: 'DELETE', accessToken });
}

export function getCompanyContacts(
  accessToken: string,
  id: string,
  params: { page?: number; limit?: number } = {},
): Promise<PaginatedResult<Contact>> {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  const qs = search.toString();
  return apiFetch(`/companies/${id}/contacts${qs ? `?${qs}` : ''}`, {
    accessToken,
  });
}

// --- Organizations --------------------------------------------------------

export function listOrganizationMembers(
  accessToken: string,
): Promise<OrganizationMember[]> {
  return apiFetch('/organizations/members', { accessToken });
}

// --- Activities -------------------------------------------------------------

function buildActivitiesQueryString(params: ActivitiesQueryParams): string {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.search) search.set('search', params.search);
  if (params.type) search.set('type', params.type);
  if (params.status) search.set('status', params.status);
  if (params.visibility) search.set('visibility', params.visibility);
  if (params.pinned !== undefined) search.set('pinned', String(params.pinned));
  if (params.contactId) search.set('contactId', params.contactId);
  if (params.companyId) search.set('companyId', params.companyId);
  if (params.createdById) search.set('createdById', params.createdById);
  if (params.occurredFrom) search.set('occurredFrom', params.occurredFrom);
  if (params.occurredTo) search.set('occurredTo', params.occurredTo);
  if (params.sortBy) search.set('sortBy', params.sortBy);
  if (params.sortOrder) search.set('sortOrder', params.sortOrder);
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function listActivities(
  accessToken: string,
  params: ActivitiesQueryParams,
): Promise<PaginatedResult<Activity>> {
  return apiFetch(`/activities${buildActivitiesQueryString(params)}`, {
    accessToken,
  });
}

export function getActivity(
  accessToken: string,
  id: string,
): Promise<Activity> {
  return apiFetch(`/activities/${id}`, { accessToken });
}

export function createActivity(
  accessToken: string,
  input: CreateActivityInput,
): Promise<Activity> {
  return apiFetch('/activities', { method: 'POST', body: input, accessToken });
}

export function updateActivity(
  accessToken: string,
  id: string,
  input: UpdateActivityInput,
): Promise<Activity> {
  return apiFetch(`/activities/${id}`, {
    method: 'PATCH',
    body: input,
    accessToken,
  });
}

export function deleteActivity(accessToken: string, id: string): Promise<void> {
  return apiFetch(`/activities/${id}`, { method: 'DELETE', accessToken });
}

export function pinActivity(
  accessToken: string,
  id: string,
): Promise<Activity> {
  return apiFetch(`/activities/${id}/pin`, { method: 'POST', accessToken });
}

export function unpinActivity(
  accessToken: string,
  id: string,
): Promise<Activity> {
  return apiFetch(`/activities/${id}/unpin`, { method: 'POST', accessToken });
}

function buildTimelineQueryString(params: TimelineQueryParams): string {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.type) search.set('type', params.type);
  if (params.createdById) search.set('createdById', params.createdById);
  if (params.occurredFrom) search.set('occurredFrom', params.occurredFrom);
  if (params.occurredTo) search.set('occurredTo', params.occurredTo);
  if (params.pinned !== undefined) search.set('pinned', String(params.pinned));
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function getContactTimeline(
  accessToken: string,
  contactId: string,
  params: TimelineQueryParams = {},
): Promise<PaginatedResult<Activity>> {
  return apiFetch(
    `/contacts/${contactId}/timeline${buildTimelineQueryString(params)}`,
    {
      accessToken,
    },
  );
}

export function getCompanyTimeline(
  accessToken: string,
  companyId: string,
  params: TimelineQueryParams = {},
): Promise<PaginatedResult<Activity>> {
  return apiFetch(
    `/companies/${companyId}/timeline${buildTimelineQueryString(params)}`,
    {
      accessToken,
    },
  );
}

export function getDealTimeline(
  accessToken: string,
  dealId: string,
  params: TimelineQueryParams = {},
): Promise<PaginatedResult<Activity>> {
  return apiFetch(
    `/deals/${dealId}/timeline${buildTimelineQueryString(params)}`,
    {
      accessToken,
    },
  );
}

// --- Pipelines --------------------------------------------------------------

function buildPipelinesQueryString(params: PipelinesQueryParams): string {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.search) search.set('search', params.search);
  if (params.includeArchived !== undefined)
    search.set('includeArchived', String(params.includeArchived));
  if (params.sortBy) search.set('sortBy', params.sortBy);
  if (params.sortOrder) search.set('sortOrder', params.sortOrder);
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function listPipelines(
  accessToken: string,
  params: PipelinesQueryParams = {},
): Promise<PaginatedResult<Pipeline>> {
  return apiFetch(`/pipelines${buildPipelinesQueryString(params)}`, {
    accessToken,
  });
}

export function getPipeline(
  accessToken: string,
  id: string,
): Promise<Pipeline> {
  return apiFetch(`/pipelines/${id}`, { accessToken });
}

export function createPipeline(
  accessToken: string,
  input: CreatePipelineInput,
): Promise<Pipeline> {
  return apiFetch('/pipelines', { method: 'POST', body: input, accessToken });
}

export function updatePipeline(
  accessToken: string,
  id: string,
  input: UpdatePipelineInput,
): Promise<Pipeline> {
  return apiFetch(`/pipelines/${id}`, {
    method: 'PATCH',
    body: input,
    accessToken,
  });
}

export function deletePipeline(accessToken: string, id: string): Promise<void> {
  return apiFetch(`/pipelines/${id}`, { method: 'DELETE', accessToken });
}

export function createStage(
  accessToken: string,
  pipelineId: string,
  input: CreateStageInput,
): Promise<PipelineStage> {
  return apiFetch(`/pipelines/${pipelineId}/stages`, {
    method: 'POST',
    body: input,
    accessToken,
  });
}

export function updateStage(
  accessToken: string,
  stageId: string,
  input: UpdateStageInput,
): Promise<PipelineStage> {
  return apiFetch(`/stages/${stageId}`, {
    method: 'PATCH',
    body: input,
    accessToken,
  });
}

export function deleteStage(
  accessToken: string,
  stageId: string,
): Promise<void> {
  return apiFetch(`/stages/${stageId}`, { method: 'DELETE', accessToken });
}

function buildBoardQueryString(params: BoardQueryParams): string {
  const search = new URLSearchParams();
  if (params.search) search.set('search', params.search);
  if (params.ownerId) search.set('ownerId', params.ownerId);
  if (params.priority) search.set('priority', params.priority);
  if (params.expectedCloseFrom)
    search.set('expectedCloseFrom', params.expectedCloseFrom);
  if (params.expectedCloseTo)
    search.set('expectedCloseTo', params.expectedCloseTo);
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function getPipelineBoard(
  accessToken: string,
  pipelineId: string,
  params: BoardQueryParams = {},
): Promise<PipelineBoard> {
  return apiFetch(
    `/pipelines/${pipelineId}/board${buildBoardQueryString(params)}`,
    {
      accessToken,
    },
  );
}

// --- Deals --------------------------------------------------------------------

function buildDealsQueryString(params: DealsQueryParams): string {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.search) search.set('search', params.search);
  if (params.pipelineId) search.set('pipelineId', params.pipelineId);
  if (params.stageId) search.set('stageId', params.stageId);
  if (params.ownerId) search.set('ownerId', params.ownerId);
  if (params.priority) search.set('priority', params.priority);
  if (params.status) search.set('status', params.status);
  if (params.expectedCloseFrom)
    search.set('expectedCloseFrom', params.expectedCloseFrom);
  if (params.expectedCloseTo)
    search.set('expectedCloseTo', params.expectedCloseTo);
  if (params.sortBy) search.set('sortBy', params.sortBy);
  if (params.sortOrder) search.set('sortOrder', params.sortOrder);
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function listDeals(
  accessToken: string,
  params: DealsQueryParams,
): Promise<PaginatedResult<Deal>> {
  return apiFetch(`/deals${buildDealsQueryString(params)}`, { accessToken });
}

export function getDeal(accessToken: string, id: string): Promise<Deal> {
  return apiFetch(`/deals/${id}`, { accessToken });
}

export function createDeal(
  accessToken: string,
  input: CreateDealInput,
): Promise<Deal> {
  return apiFetch('/deals', { method: 'POST', body: input, accessToken });
}

export function updateDeal(
  accessToken: string,
  id: string,
  input: UpdateDealInput,
): Promise<Deal> {
  return apiFetch(`/deals/${id}`, {
    method: 'PATCH',
    body: input,
    accessToken,
  });
}

export function deleteDeal(accessToken: string, id: string): Promise<void> {
  return apiFetch(`/deals/${id}`, { method: 'DELETE', accessToken });
}

export function moveDeal(
  accessToken: string,
  id: string,
  input: MoveDealInput,
): Promise<Deal> {
  return apiFetch(`/deals/${id}/move`, {
    method: 'PATCH',
    body: input,
    accessToken,
  });
}

// --- AI ---------------------------------------------------------------

export function getAiHealth(accessToken: string): Promise<AiHealthResponse> {
  return apiFetch('/ai/health', { accessToken });
}

// --- AI Summaries (Sprint 7) --------------------------------------------
// Every summary call resolves to a 200 with `AiSummaryResponse`
// (`status: 'ok' | 'unavailable'`) — never a thrown ApiError for an AI
// failure specifically, since the API never surfaces one as an HTTP
// error status. Components branch on `.status`, not on catching.

export function getContactSummary(
  accessToken: string,
  id: string,
): Promise<AiSummaryResponse> {
  return apiFetch(`/ai/summaries/contact/${id}`, { accessToken });
}

export function getCompanySummary(
  accessToken: string,
  id: string,
): Promise<AiSummaryResponse> {
  return apiFetch(`/ai/summaries/company/${id}`, { accessToken });
}

export function getDealSummary(
  accessToken: string,
  id: string,
): Promise<AiSummaryResponse> {
  return apiFetch(`/ai/summaries/deal/${id}`, { accessToken });
}

export function getPipelineSummary(
  accessToken: string,
  id: string,
): Promise<AiSummaryResponse> {
  return apiFetch(`/ai/summaries/pipeline/${id}`, { accessToken });
}

export function getActivitySummary(
  accessToken: string,
  id: string,
): Promise<AiSummaryResponse> {
  return apiFetch(`/ai/summaries/activity/${id}`, { accessToken });
}

// --- AI Sales Assistant (Sprint 8) --------------------------------------
// Same contract shape as the summary functions above: every call
// resolves 200 with `{status: 'ok' | 'unavailable'}`, never a thrown
// ApiError for an AI-layer failure specifically.

export function getDealNextAction(
  accessToken: string,
  dealId: string,
): Promise<AiRecommendationResponse> {
  return apiFetch(`/ai/sales/deals/${dealId}/next-action`, { accessToken });
}

export function getDealCoaching(
  accessToken: string,
  dealId: string,
): Promise<AiRecommendationResponse> {
  return apiFetch(`/ai/sales/deals/${dealId}/coaching`, { accessToken });
}

export function getDealFollowUp(
  accessToken: string,
  dealId: string,
): Promise<AiRecommendationResponse> {
  return apiFetch(`/ai/sales/deals/${dealId}/follow-up`, { accessToken });
}

export function getDealRiskAnalysis(
  accessToken: string,
  dealId: string,
): Promise<AiRecommendationResponse> {
  return apiFetch(`/ai/sales/deals/${dealId}/risk-analysis`, { accessToken });
}

export function getContactFollowUpEmail(
  accessToken: string,
  contactId: string,
): Promise<AiEmailDraftResponse> {
  return apiFetch(`/ai/sales/contacts/${contactId}/email`, { accessToken });
}

// --- RAG Knowledge Base (Sprint 9) --------------------------------------

function buildDocumentsQueryString(params: DocumentsQueryParams): string {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.search) search.set('search', params.search);
  if (params.status) search.set('status', params.status);
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

/**
 * The one endpoint that isn't JSON in, JSON out — `multipart/form-data`
 * doesn't go through `apiFetch` because a browser needs to set the
 * request's `Content-Type` (with its multipart boundary) itself; setting
 * it manually here would break the upload.
 */
export async function uploadDocument(
  accessToken: string,
  file: File,
): Promise<Document> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_URL}/documents/upload`, {
    method: 'POST',
    credentials: 'include',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: formData,
  });

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'message' in payload
        ? extractMessage((payload as { message: unknown }).message)
        : `Request failed with status ${response.status}`;
    throw new ApiError(response.status, message);
  }
  return payload as Document;
}

export function listDocuments(
  accessToken: string,
  params: DocumentsQueryParams,
): Promise<PaginatedResult<DocumentSummary>> {
  return apiFetch(`/documents${buildDocumentsQueryString(params)}`, {
    accessToken,
  });
}

export function getDocument(
  accessToken: string,
  id: string,
): Promise<Document> {
  return apiFetch(`/documents/${id}`, { accessToken });
}

export function deleteDocument(accessToken: string, id: string): Promise<void> {
  return apiFetch(`/documents/${id}`, { method: 'DELETE', accessToken });
}

export function reindexDocument(
  accessToken: string,
  id: string,
): Promise<Document> {
  return apiFetch(`/documents/${id}/reindex`, { method: 'POST', accessToken });
}

export function getDocumentChunks(
  accessToken: string,
  id: string,
  params: { page?: number; limit?: number } = {},
): Promise<PaginatedResult<DocumentChunkPreview>> {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  const qs = search.toString();
  return apiFetch(`/documents/${id}/chunks${qs ? `?${qs}` : ''}`, {
    accessToken,
  });
}

export function ragQuery(
  accessToken: string,
  input: RagQueryInput,
): Promise<AiRagAnswerResponse> {
  return apiFetch('/rag/query', { method: 'POST', body: input, accessToken });
}

export function getRagSources(
  accessToken: string,
  queryId: string,
): Promise<AiRagSource[]> {
  return apiFetch(`/rag/sources/${queryId}`, { accessToken });
}
