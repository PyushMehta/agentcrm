import type {
  Activity,
  ActivitiesQueryParams,
  AgentConfirmInput,
  AgentDecideInput,
  AgentResponse,
  AgentToolDefinition,
  AiEmailDraftResponse,
  AiHealthResponse,
  AiLeadScoreResponse,
  AiRagAnswerResponse,
  AiRagSource,
  AiRecommendationResponse,
  AiSummaryResponse,
  BoardQueryParams,
  ChatAnswerResponse,
  Company,
  CompaniesQueryParams,
  Contact,
  ContactsQueryParams,
  Conversation,
  ConversationsQueryParams,
  ConversationSummary,
  CreateActivityInput,
  CreateCompanyInput,
  CreateContactInput,
  CreateDealInput,
  CreatePipelineInput,
  CreateStageInput,
  CreateWorkflowInput,
  ConvertLeadInput,
  ConvertLeadResult,
  Deal,
  DealsQueryParams,
  Document,
  DocumentChunkPreview,
  DocumentsQueryParams,
  DocumentSummary,
  ConnectEmailAccountInput,
  EmailAccount,
  EmailMessage,
  EmailMessagesQueryParams,
  CreateFieldMappingInput,
  DataImportEntityType,
  DataImportRecord,
  ExportRequestInput,
  FieldMappingDict,
  FieldMappingRecord,
  ImportHistoryQueryParams,
  ImportExecuteResult,
  ImportPreviewResult,
  CreateCustomFieldInput,
  CustomField,
  CustomFieldEntityType,
  CustomFieldsCatalog,
  CustomFieldsQueryParams,
  UpdateCustomFieldInput,
  DetectDuplicatesQueryParams,
  DuplicateDetectionRules,
  DuplicateMatch,
  MergeExecuteResult,
  MergeHistoryQueryParams,
  MergeHistoryRecord,
  MergePreviewResult,
  MergeRequestInput,
  ScorePairInput,
  ScorePairResult,
  UpdateDuplicateDetectionRulesInput,
  Lead,
  LeadsQueryParams,
  MarkAllReadResult,
  MoveDealInput,
  Notification,
  NotificationsQueryParams,
  OrganizationMember,
  PaginatedResult,
  Pipeline,
  PipelineBoard,
  PipelinesQueryParams,
  PipelineStage,
  RagQueryInput,
  RenameConversationInput,
  SendEmailInput,
  SendMessageInput,
  SyncEmailAccountResult,
  TestWorkflowInput,
  TimelineQueryParams,
  UpdateActivityInput,
  UpdateCompanyInput,
  UpdateContactInput,
  UpdateDealInput,
  UpdateLeadScoreInput,
  UpdatePipelineInput,
  UpdateStageInput,
  UpdateWorkflowInput,
  Workflow,
  WorkflowExecutionResult,
  WorkflowsQueryParams,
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

// --- Automation Workflows (Sprint 10) ------------------------------------

function buildWorkflowsQueryString(params: WorkflowsQueryParams): string {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.search) search.set('search', params.search);
  if (params.event) search.set('event', params.event);
  if (params.enabled !== undefined)
    search.set('enabled', String(params.enabled));
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function listWorkflows(
  accessToken: string,
  params: WorkflowsQueryParams = {},
): Promise<PaginatedResult<Workflow>> {
  return apiFetch(`/workflows${buildWorkflowsQueryString(params)}`, {
    accessToken,
  });
}

export function getWorkflow(
  accessToken: string,
  id: string,
): Promise<Workflow> {
  return apiFetch(`/workflows/${id}`, { accessToken });
}

export function createWorkflow(
  accessToken: string,
  input: CreateWorkflowInput,
): Promise<Workflow> {
  return apiFetch('/workflows', { method: 'POST', body: input, accessToken });
}

export function updateWorkflow(
  accessToken: string,
  id: string,
  input: UpdateWorkflowInput,
): Promise<Workflow> {
  return apiFetch(`/workflows/${id}`, {
    method: 'PATCH',
    body: input,
    accessToken,
  });
}

export function deleteWorkflow(accessToken: string, id: string): Promise<void> {
  return apiFetch(`/workflows/${id}`, { method: 'DELETE', accessToken });
}

export function enableWorkflow(
  accessToken: string,
  id: string,
): Promise<Workflow> {
  return apiFetch(`/workflows/${id}/enable`, {
    method: 'PATCH',
    accessToken,
  });
}

export function disableWorkflow(
  accessToken: string,
  id: string,
): Promise<Workflow> {
  return apiFetch(`/workflows/${id}/disable`, {
    method: 'PATCH',
    accessToken,
  });
}

export function testWorkflow(
  accessToken: string,
  id: string,
  input: TestWorkflowInput = {},
): Promise<WorkflowExecutionResult> {
  return apiFetch(`/workflows/${id}/test`, {
    method: 'POST',
    body: input,
    accessToken,
  });
}

// --- AI Chat Assistant (Sprint 11) ---------------------------------------
// `sendMessage` always resolves 200 with `ChatAnswerResponse`
// (`status: 'ok' | 'unavailable'`) — never a thrown ApiError for an AI
// failure specifically, same contract as every AI endpoint since Sprint 7.

export function sendMessage(
  accessToken: string,
  input: SendMessageInput,
): Promise<ChatAnswerResponse> {
  return apiFetch('/chat', { method: 'POST', body: input, accessToken });
}

function buildConversationsQueryString(
  params: ConversationsQueryParams,
): string {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.search) search.set('search', params.search);
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function listConversations(
  accessToken: string,
  params: ConversationsQueryParams = {},
): Promise<PaginatedResult<ConversationSummary>> {
  return apiFetch(
    `/chat/conversations${buildConversationsQueryString(params)}`,
    {
      accessToken,
    },
  );
}

export function getConversation(
  accessToken: string,
  id: string,
): Promise<Conversation> {
  return apiFetch(`/chat/conversations/${id}`, { accessToken });
}

export function deleteConversation(
  accessToken: string,
  id: string,
): Promise<void> {
  return apiFetch(`/chat/conversations/${id}`, {
    method: 'DELETE',
    accessToken,
  });
}

export function renameConversation(
  accessToken: string,
  id: string,
  input: RenameConversationInput,
): Promise<Conversation> {
  return apiFetch(`/chat/conversations/${id}/title`, {
    method: 'PATCH',
    body: input,
    accessToken,
  });
}

export function regenerateLastMessage(
  accessToken: string,
  id: string,
): Promise<ChatAnswerResponse> {
  return apiFetch(`/chat/conversations/${id}/regenerate`, {
    method: 'POST',
    accessToken,
  });
}

// --- AI Agent / Tool Calling (Sprint 12) ---------------------------------
// `agentDecide` always resolves 200 with `AgentResponse`
// (`status: 'ok' | 'unavailable'`), same never-throw-for-an-AI-failure
// contract every AI endpoint in this app follows since Sprint 7. A
// `status: 'ok'` result with `requiresConfirmation: true` means a WRITE
// tool was proposed but NOT executed — call `agentConfirm` with the
// exact same `tool`/`arguments` to actually run it, or just discard the
// response locally to "cancel" (nothing was ever executed, so there is
// nothing to undo).

export function agentDecide(
  accessToken: string,
  input: AgentDecideInput,
): Promise<AgentResponse> {
  return apiFetch('/agent/decide', {
    method: 'POST',
    body: input,
    accessToken,
  });
}

export function agentConfirm(
  accessToken: string,
  input: AgentConfirmInput,
): Promise<AgentResponse> {
  return apiFetch('/agent/confirm', {
    method: 'POST',
    body: input,
    accessToken,
  });
}

export function listAgentTools(
  accessToken: string,
): Promise<AgentToolDefinition[]> {
  return apiFetch('/agent/tools', { accessToken });
}

// --- Email (Sprint 13) -----------------------------------------------------

export function listEmailAccounts(
  accessToken: string,
): Promise<EmailAccount[]> {
  return apiFetch('/email/accounts', { accessToken });
}

export function connectEmailAccount(
  accessToken: string,
  input: ConnectEmailAccountInput,
): Promise<EmailAccount> {
  return apiFetch('/email/accounts', {
    method: 'POST',
    body: input,
    accessToken,
  });
}

export function disconnectEmailAccount(
  accessToken: string,
  id: string,
): Promise<void> {
  return apiFetch(`/email/accounts/${id}`, { method: 'DELETE', accessToken });
}

export function syncEmailAccount(
  accessToken: string,
  id: string,
): Promise<SyncEmailAccountResult> {
  return apiFetch(`/email/accounts/${id}/sync`, {
    method: 'POST',
    accessToken,
  });
}

export function sendEmail(
  accessToken: string,
  accountId: string,
  input: SendEmailInput,
): Promise<EmailMessage> {
  return apiFetch(`/email/accounts/${accountId}/send`, {
    method: 'POST',
    body: input,
    accessToken,
  });
}

function buildEmailMessagesQueryString(
  params: EmailMessagesQueryParams,
): string {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.search) search.set('search', params.search);
  if (params.emailAccountId)
    search.set('emailAccountId', params.emailAccountId);
  if (params.contactId) search.set('contactId', params.contactId);
  if (params.companyId) search.set('companyId', params.companyId);
  if (params.threadId) search.set('threadId', params.threadId);
  if (params.direction) search.set('direction', params.direction);
  if (params.sortOrder) search.set('sortOrder', params.sortOrder);
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function listEmailMessages(
  accessToken: string,
  params: EmailMessagesQueryParams,
): Promise<PaginatedResult<EmailMessage>> {
  return apiFetch(`/email/messages${buildEmailMessagesQueryString(params)}`, {
    accessToken,
  });
}

export function getEmailMessage(
  accessToken: string,
  id: string,
): Promise<EmailMessage> {
  return apiFetch(`/email/messages/${id}`, { accessToken });
}

export function getEmailThread(
  accessToken: string,
  id: string,
): Promise<EmailMessage[]> {
  return apiFetch(`/email/messages/${id}/thread`, { accessToken });
}

export function getContactEmailHistory(
  accessToken: string,
  contactId: string,
  limit = 10,
): Promise<EmailMessage[]> {
  return apiFetch(`/email/contacts/${contactId}/history?limit=${limit}`, {
    accessToken,
  });
}

export function getCompanyEmailHistory(
  accessToken: string,
  companyId: string,
  limit = 10,
): Promise<EmailMessage[]> {
  return apiFetch(`/email/companies/${companyId}/history?limit=${limit}`, {
    accessToken,
  });
}

// --- Notifications (Sprint 14) ----------------------------------------------

function buildNotificationsQueryString(
  params: NotificationsQueryParams,
): string {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.search) search.set('search', params.search);
  if (params.type) search.set('type', params.type);
  if (params.priority) search.set('priority', params.priority);
  if (params.isRead !== undefined) search.set('isRead', String(params.isRead));
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function listNotifications(
  accessToken: string,
  params: NotificationsQueryParams,
): Promise<PaginatedResult<Notification>> {
  return apiFetch(`/notifications${buildNotificationsQueryString(params)}`, {
    accessToken,
  });
}

export function listUnreadNotifications(
  accessToken: string,
  params: NotificationsQueryParams = {},
): Promise<PaginatedResult<Notification>> {
  return apiFetch(
    `/notifications/unread${buildNotificationsQueryString(params)}`,
    { accessToken },
  );
}

export function markNotificationRead(
  accessToken: string,
  id: string,
): Promise<Notification> {
  return apiFetch(`/notifications/${id}/read`, {
    method: 'PATCH',
    accessToken,
  });
}

export function markAllNotificationsRead(
  accessToken: string,
): Promise<MarkAllReadResult> {
  return apiFetch('/notifications/read-all', {
    method: 'PATCH',
    accessToken,
  });
}

export function deleteNotification(
  accessToken: string,
  id: string,
): Promise<void> {
  return apiFetch(`/notifications/${id}`, { method: 'DELETE', accessToken });
}

// --- Leads (Sprint 15) -------------------------------------------------

function buildLeadsQueryString(params: LeadsQueryParams): string {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.search) search.set('search', params.search);
  if (params.status) search.set('status', params.status);
  if (params.source) search.set('source', params.source);
  if (params.scoreMin !== undefined)
    search.set('scoreMin', String(params.scoreMin));
  if (params.scoreMax !== undefined)
    search.set('scoreMax', String(params.scoreMax));
  if (params.sortBy) search.set('sortBy', params.sortBy);
  if (params.sortOrder) search.set('sortOrder', params.sortOrder);
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function listLeads(
  accessToken: string,
  params: LeadsQueryParams,
): Promise<PaginatedResult<Lead>> {
  return apiFetch(`/leads${buildLeadsQueryString(params)}`, { accessToken });
}

export function getLead(accessToken: string, id: string): Promise<Lead> {
  return apiFetch(`/leads/${id}`, { accessToken });
}

export function updateLeadScore(
  accessToken: string,
  id: string,
  input: UpdateLeadScoreInput,
): Promise<Lead> {
  return apiFetch(`/leads/${id}/score`, {
    method: 'PATCH',
    body: input,
    accessToken,
  });
}

export function convertLead(
  accessToken: string,
  id: string,
  input: ConvertLeadInput,
): Promise<ConvertLeadResult> {
  return apiFetch(`/leads/${id}/convert`, {
    method: 'POST',
    body: input,
    accessToken,
  });
}

export function getAiLeadScore(
  accessToken: string,
  id: string,
): Promise<AiLeadScoreResponse> {
  return apiFetch(`/ai/leads/${id}/score`, { accessToken });
}

// --- Import / Export (Sprint 16) ---------------------------------------

interface ImportRequestParams {
  file: File;
  entityType: DataImportEntityType;
  fieldMapping: FieldMappingDict;
  defaultPipelineId?: string;
  defaultStageId?: string;
  mappingName?: string;
}

function buildImportFormData(params: ImportRequestParams): FormData {
  const formData = new FormData();
  formData.append('file', params.file);
  formData.append('entityType', params.entityType);
  formData.append('fieldMapping', JSON.stringify(params.fieldMapping));
  if (params.defaultPipelineId)
    formData.append('defaultPipelineId', params.defaultPipelineId);
  if (params.defaultStageId)
    formData.append('defaultStageId', params.defaultStageId);
  if (params.mappingName) formData.append('mappingName', params.mappingName);
  return formData;
}

/** Shared by preview/execute — a file upload, so this builds its own
 * `fetch` call rather than going through `apiFetch` (which always
 * JSON-encodes its body): the browser must set `multipart/form-data`'s
 * boundary itself, same reasoning as Sprint 9's `uploadDocument`. */
async function importFetch<T>(
  path: string,
  accessToken: string,
  params: ImportRequestParams,
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: buildImportFormData(params),
  });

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

export function previewImport(
  accessToken: string,
  params: ImportRequestParams,
): Promise<ImportPreviewResult> {
  return importFetch('/import/preview', accessToken, params);
}

export function executeImport(
  accessToken: string,
  params: ImportRequestParams,
): Promise<ImportExecuteResult> {
  return importFetch('/import/execute', accessToken, params);
}

export function listImportHistory(
  accessToken: string,
  params: ImportHistoryQueryParams,
): Promise<PaginatedResult<DataImportRecord>> {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.status) search.set('status', params.status);
  if (params.entityType) search.set('entityType', params.entityType);
  const qs = search.toString();
  return apiFetch(`/import/history${qs ? `?${qs}` : ''}`, { accessToken });
}

export function createFieldMapping(
  accessToken: string,
  input: CreateFieldMappingInput,
): Promise<FieldMappingRecord> {
  return apiFetch('/import/mappings', {
    method: 'POST',
    body: input,
    accessToken,
  });
}

export function listFieldMappings(
  accessToken: string,
  entityType?: DataImportEntityType,
): Promise<FieldMappingRecord[]> {
  return apiFetch(
    `/import/mappings${entityType ? `?entityType=${entityType}` : ''}`,
    { accessToken },
  );
}

export function deleteFieldMapping(
  accessToken: string,
  id: string,
): Promise<void> {
  return apiFetch(`/import/mappings/${id}`, {
    method: 'DELETE',
    accessToken,
  });
}

/**
 * Downloads an export as a real browser file-save, not just a data
 * fetch — the one `api-client.ts` function with this side effect,
 * justified by exports having no other meaningful return value (see
 * README.md "Import / Export §Frontend overview"). Reads the filename
 * from `Content-Disposition` rather than guessing it, so it always
 * matches what `ExportService` actually named the file.
 */
export async function downloadExport(
  accessToken: string,
  input: ExportRequestInput,
): Promise<void> {
  const response = await fetch(`${API_URL}/export`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    const message =
      payload && typeof payload === 'object' && 'message' in payload
        ? extractMessage((payload as { message: unknown }).message)
        : `Request failed with status ${response.status}`;
    throw new ApiError(response.status, message);
  }

  const disposition = response.headers.get('Content-Disposition') ?? '';
  const match = /filename="([^"]+)"/.exec(disposition);
  const filename = match ? match[1] : `export.${input.format}`;

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// --- Custom Fields (Sprint 17) ------------------------------------------

export function createCustomField(
  accessToken: string,
  input: CreateCustomFieldInput,
): Promise<CustomField> {
  return apiFetch('/admin/custom-fields', {
    method: 'POST',
    body: input,
    accessToken,
  });
}

export function listCustomFields(
  accessToken: string,
  params: CustomFieldsQueryParams = {},
): Promise<PaginatedResult<CustomField>> {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.entityType) search.set('entityType', params.entityType);
  const qs = search.toString();
  return apiFetch(`/admin/custom-fields${qs ? `?${qs}` : ''}`, { accessToken });
}

/** Every active custom field for one entity type, unpaginated — what
 * the dynamic field inputs on a Contact/Company/Deal form/detail page
 * actually need (a limit of 50 per entity type, see the API's own
 * limit, makes "just fetch them all" reasonable). */
export async function listActiveCustomFields(
  accessToken: string,
  entityType: CustomFieldEntityType,
): Promise<CustomField[]> {
  const result = await listCustomFields(accessToken, {
    entityType,
    limit: 100,
  });
  return result.data;
}

export function getCustomField(
  accessToken: string,
  id: string,
): Promise<CustomField> {
  return apiFetch(`/admin/custom-fields/${id}`, { accessToken });
}

export function updateCustomField(
  accessToken: string,
  id: string,
  input: UpdateCustomFieldInput,
): Promise<CustomField> {
  return apiFetch(`/admin/custom-fields/${id}`, {
    method: 'PATCH',
    body: input,
    accessToken,
  });
}

export function deleteCustomField(
  accessToken: string,
  id: string,
): Promise<void> {
  return apiFetch(`/admin/custom-fields/${id}`, {
    method: 'DELETE',
    accessToken,
  });
}

export function getCustomFieldsCatalog(
  accessToken: string,
): Promise<CustomFieldsCatalog> {
  return apiFetch('/admin/custom-fields-catalog', { accessToken });
}

// --- Duplicate Detection & Merge (Sprint 18) ------------------------------

export function scanDuplicates(
  accessToken: string,
  params: DetectDuplicatesQueryParams,
): Promise<PaginatedResult<DuplicateMatch>> {
  const search = new URLSearchParams();
  search.set('entityType', params.entityType);
  if (params.scoreThreshold !== undefined)
    search.set('scoreThreshold', String(params.scoreThreshold));
  if (params.method) search.set('method', params.method);
  if (params.recordId) search.set('recordId', params.recordId);
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  return apiFetch(`/duplicate-detection/scan?${search.toString()}`, {
    method: 'POST',
    accessToken,
  });
}

export function scoreDuplicatePair(
  accessToken: string,
  input: ScorePairInput,
): Promise<ScorePairResult> {
  return apiFetch('/duplicate-detection/score-pair', {
    method: 'POST',
    body: input,
    accessToken,
  });
}

export function getDuplicateDetectionRules(
  accessToken: string,
  entityType: DetectDuplicatesQueryParams['entityType'],
): Promise<DuplicateDetectionRules> {
  return apiFetch(`/duplicate-detection/rules?entityType=${entityType}`, {
    accessToken,
  });
}

export function updateDuplicateDetectionRules(
  accessToken: string,
  input: UpdateDuplicateDetectionRulesInput,
): Promise<DuplicateDetectionRules> {
  return apiFetch('/duplicate-detection/rules', {
    method: 'PATCH',
    body: input,
    accessToken,
  });
}

export function previewMerge(
  accessToken: string,
  input: MergeRequestInput,
): Promise<MergePreviewResult> {
  return apiFetch('/merge/preview', {
    method: 'POST',
    body: input,
    accessToken,
  });
}

export function executeMerge(
  accessToken: string,
  input: MergeRequestInput,
): Promise<MergeExecuteResult> {
  return apiFetch('/merge/execute', {
    method: 'POST',
    body: input,
    accessToken,
  });
}

export function listMergeHistory(
  accessToken: string,
  params: MergeHistoryQueryParams = {},
): Promise<PaginatedResult<MergeHistoryRecord>> {
  const search = new URLSearchParams();
  if (params.entityType) search.set('entityType', params.entityType);
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  const qs = search.toString();
  return apiFetch(`/merge/history${qs ? `?${qs}` : ''}`, { accessToken });
}

export function getMergeHistoryDetail(
  accessToken: string,
  id: string,
): Promise<MergeHistoryRecord> {
  return apiFetch(`/merge/history/${id}`, { accessToken });
}
