# AgentCRM — Sprint Planning 15–26 + Final Phases

**Status:** Strategic planning for Sprints 15–26 and Final Phases A & B (created while Sprint 14 is being built)

**Document:** Long-form analysis of remaining sprints, dependency maps, architectural implications, and scope decisions.

---

## Executive Summary

Sprints 14–26 deliver the full CRM feature set, enterprise capabilities, and productization path. The architecture from Sprints 1–13 (modular design, AI abstraction, graceful degradation) provides the foundation. Every sprint from 15 onward must prioritize:

1. **Forkability** — Enable non-technical customization via config/Developer Mode, not code edits
2. **Minimal rework** — Design for cumulative value; avoid decisions that require major refactors later
3. **Architectural consistency** — Respect established layer boundaries, feature modules, and AI abstraction
4. **Interview quality** — Code and decisions must be legible and exemplary of SaaS patterns
5. **Graceful degradation** — New features must never break core CRUD or existing AI features

---

## Dependency Graph & Build Order

### Dependency Clusters

**Cluster A: Data Model Extensibility (Sprints 15–18)**

- **15. Lead Management** → requires Contact/Deal tracking infrastructure
- **17. Custom Fields & Objects** → enables 15, 21, future vertical customization
- **18. Duplicate Detection & Merge** → depends on mature Contact/Company/Deal data
- **16. CSV/JSON Import Export** → depends on above to import data safely

_Rationale:_ Custom Fields is foundational for forkability (agencies need to add fields per client). Lead Management and Duplicate Detection deepen CRM value. Import/Export comes last in this cluster to avoid re-exporting as custom fields change.

**Cluster B: Integration & Automation (Sprints 19–20, 21)**

- **19. Workflow Engine V2** → webhooks, Zapier/Make connectors
- **20. AI Governance** → rate limits, quotas, token usage (rate-limits impact all AI downstream)
- **21. AI Enrichment** → uses Workflow Engine for triggers, AI Governance for budgets

_Rationale:_ Workflow V2 and AI Governance are orthogonal but both gate 21 (enrichment needs both orchestration and quotas). Build them in parallel conceptually; order matters less here than having both ready before enrichment.

**Cluster C: Communication & Revenue (Sprints 22–26)**

- **22. CPQ** → quote/proposal generation; depends on mature data model + AI features
- **23. Multi-channel Communication** → SMS, WhatsApp (SMS added after email is mature)
- **24. Real-time Infrastructure** → WebSockets, SSE (gates live chat, live notifications, live board)
- **25. Enterprise Authentication** → SSO/SAML/OIDC (matures auth layer for self-hosted Enterprise deployments)
- **26. Source Code Productization** → licensing, update delivery (shipping the starter kit itself)

_Rationale:_ CPQ and multi-channel are vertical-specific revenue drivers. Real-time infra is a platform investment (needed for live features across all modules). Enterprise auth is a late-stage capability for large fork deployments. Productization is the final sprint (shipping the code as a product).

---

## Sprint-by-Sprint Analysis

### Sprint 15: Lead Management

**Goal:** Implement lead scoring, lead conversion tracking, and lead source attribution.

**Scope:**

- **Backend:**
  - `Leads` table (or: leverage `Contact` with `source` + `leadScore` fields, easier for forkability)
  - Lead scoring algorithm (AI-based or rule-based; configurable in Developer Mode)
  - Lead conversion tracking (Contact → Deal transition, with timestamp)
  - Lead source attribution (WEBSITE | REFERRAL | COLD_OUTREACH | SOCIAL_MEDIA | EVENT | OTHER — already in Contact.source, reuse)
  - `GET /leads` (scoped list, filterable by score, source, status)
  - `PATCH /leads/:id/score` (manual override of AI score)
  - `PATCH /leads/:id/convert` (converts lead to active Contact, links to Deal if provided)

- **Frontend:**
  - Lead scoring card on Contact detail (show score, reason, last updated)
  - Lead list view (sort by score, filter by score range/source)
  - Bulk convert UI (select leads, convert to Deals in batch)
  - AI-powered "Lead Scoring" card (reuses AiAssistantCard pattern from Sprint 8)

- **AI:**
  - New prompt template: `lead-scoring` (factors: engagement signals, recency, firmographic data, email open rates if available)
  - Surfaces via `GET /ai/leads/:id/score`

**Architectural Implications:**

- **No new table:** Reuse `Contact` with `leadScore` (nullable integer 0–100) and `convertedAt` (nullable timestamp).
- **Lead concept is soft:** A Lead is a Contact with `status: LEAD`. Moving to `status: ACTIVE` after conversion is the transition, not a separate entity.
- **Lead scoring is AI-optional:** Rule-based default (if no AI), AI-enhanced if available. Configurable in Developer Mode.
- **Forkability:** Agencies can disable lead scoring entirely or extend with custom scoring logic via Developer Mode.

**Risks & Decisions:**

1. **"Should lead scoring be persistent or computed fresh?"** → Persist the score (`Contact.leadScore`) but recompute on demand (endpoint exists to refresh). This keeps the Contact data clean and allows for historical tracking (see when a lead's score improved).
2. **"What if a Contact is both a lead and a customer?"** → A Contact can be converted to `status: ACTIVE` without deleting as a lead. A single contact can be both. The relationship is flexible by design.
3. **Duplicate handling:** Lead merge logic covered in Sprint 18 (Duplicate Detection); avoid pre-empting it here.

**Future Impacts:**

- Sprint 18 (Duplicate Detection) will merge leads and their scores
- Sprint 20 (AI Governance) may rate-limit lead scoring calls
- Sprint 21 (AI Enrichment) may auto-score new contacts on creation

**Interview Questions (for implementation review):**

1. How does lead scoring gracefully degrade if the AI provider is down?
2. What's the schema for `Contact.leadScore`? Why nullable?
3. How do you prevent duplicate lead scores if scoring is asynchronous later?
4. What triggers a lead → active conversion in the UI vs. the API?

---

### Sprint 16: CSV/JSON Import Export

**Goal:** Full data import with field mapping and bulk export.

**Scope:**

- **Backend:**
  - `POST /import` (accept CSV/JSON, validate, dry-run, execute, return results)
  - `POST /export` (full data export as CSV or JSON, scoped to Organization)
  - Import validation: duplicate detection, missing required fields, data type validation
  - Field mapping UI for imports (allow mapping CSV columns to Contact/Company/Deal fields, including custom fields from Sprint 17)
  - Import history in Admin (who imported what, how many records, errors logged)

- **Frontend:**
  - Import wizard (upload, preview, field mapping, execute, results)
  - Export modal (choose format, date range if applicable)
  - Import history view (Admin only)

- **Database:**
  - No schema change required (piggybacking on existing data model)
  - New `DataImport` audit table (tracks imports for history and GDPR purposes)

**Architectural Implications:**

- **Import as transactional operation:** Either all records succeed or none; no partial imports (simpler than partial, more robust for data integrity).
- **Field mapping as a first-class concept:** The user's CSV column → CRM field mapping is stored and reusable (next import can re-use a previous mapping).
- **Validation layer:** Reuse existing DTOs for validation (ContactCreateDto, CompanyCreateDto, etc.) rather than duplicating validation logic.
- **Custom fields awareness:** Sprint 17 will introduce dynamic fields; import must be aware of them.

**Risks & Decisions:**

1. **Transactional vs. partial import?** → **Transactional** is safer. Partial imports (80 succeed, 20 fail) leave ambiguous state.
2. **File size limits?** → Set a practical limit (10MB for CSV, 100k rows) to prevent abuse without breaking legitimate use cases.
3. **Duplicate detection on import?** → Run a soft duplicate check (warn user, allow override) but don't auto-merge. Let user decide.

**Future Impacts:**

- Sprint 17 (Custom Fields) adds dynamic field support to import mapping
- Sprint 19 (Workflow V2) might auto-trigger on bulk imports
- Sprint 26 (Productization) will market data portability as a feature

**Interview Questions:**

1. Why transactional import instead of partial success?
2. How do you handle CSV encoding (UTF-8 vs. Latin-1 vs. auto-detect)?
3. What's the schema for a reusable field mapping?
4. How does import interact with custom fields added in Sprint 17?

---

### Sprint 17: Custom Fields & Objects

**Goal:** Allow Admins to add custom fields and custom objects without code changes.

**Scope:**

- **Backend:**
  - `CustomField` schema (name, type [text | number | date | select | checkbox], entity [Contact | Company | Deal], required, defaultValue, options)
  - `CustomObject` schema (name, fields [], permissions)
  - Admin API: CRUD for custom fields/objects
  - Stores custom field values in `jsonb` columns on Contact/Company/Deal (no schema migrations)
  - List/search/filter respects custom fields

- **Frontend:**
  - Custom field builder UI (Admin only)
  - Dynamic forms that render custom fields alongside built-in ones
  - Custom object list views

- **Database:**
  - Add `customFields` (jsonb) to Contact, Company, Deal tables
  - New `CustomField` and `CustomObject` tables in `prisma/schema.prisma`
  - No per-field migrations; schema is flexible by design

**Architectural Implications:**

- **JSONB storage, not dynamic schema columns:** Avoids N migrations per new field. Custom fields live in a single `customFields: Record<string, any>` column.
- **Validation in application layer, not database:** A CustomField definition includes type/constraints; validation logic in Service layer validates against it.
- **Forkability:** This is the enabler for agency white-labeling (client A needs custom fields, client B needs different ones, both branches of the same codebase).
- **Future custom objects:** Reserved for later; this sprint focuses on custom _fields_ on existing entities.

**Risks & Decisions:**

1. **JSON schema validation:** How do you validate that a Contact's `customFields` matches the defined CustomField schema? → **Zod or similar** in the Service layer; validates on write.
2. **Search/filter over custom fields:** Full-text search over JSONB is slower than indexed columns. Set limits (50 custom fields max per entity?) to keep queries performant.
3. **Backwards compatibility:** Old Contacts without custom fields work fine (customFields is nullable or defaults to `{}`).

**Future Impacts:**

- Sprint 16 (Import) must handle custom fields in field mapping
- Sprint 18 (Duplicate Detection) must consider custom fields when detecting duplicates
- Sprint 20 (AI Governance) may need to rate-limit based on custom field operations
- Sprints 21+ (Enrichment, CPQ, etc.) may populate custom fields

**Interview Questions:**

1. Why JSONB over adding schema columns?
2. How do you prevent a custom field type from breaking existing data?
3. What's the maximum number of custom fields before performance degrades?
4. How do search/filter work on custom fields?
5. Can custom fields be required? What happens to existing records?

---

### Sprint 18: Duplicate Detection & Merge

**Goal:** AI-assisted duplicate detection and safe record merging.

**Scope:**

- **Backend:**
  - `POST /contacts/detect-duplicates` (AI or rule-based scan, returns similarity scores)
  - `POST /contacts/:id/merge` (merge source into target, handles all relationships)
  - Same for Companies and Deals
  - Merge rules: Keep target's main data; merge Activities/Deals/Relationships from source

- **Frontend:**
  - Duplicate detection scanner (Admin: "Scan for duplicates" button)
  - Merge UI (view both records, select which fields to keep, merge/cancel)
  - Merge history (audit log of merges)

- **Database:**
  - New `MergeHistory` table (audit trail: source id, target id, merged_at, merged_by)
  - No schema change otherwise

**Architectural Implications:**

- **AI-powered default, rule-based fallback:** Use an AI model to score potential duplicates, but allow rule-based matching (same email, same company + name) as a free alternative.
- **Merge is transactional:** All relationships updated in one transaction; no partial merges.
- **Relationships are complex:** A Contact can appear in Deals, Activities, Timeline entries. A merge must update all of these.
- **Forkability:** Merge rules can be configured in Developer Mode (e.g., "match on email only" vs. "match on name + company").

**Risks & Decisions:**

1. **Merge reversibility?** → No. Merges are immutable, logged, audit-trailed. Undo is manual (contact support). This is safer than a fragile undo.
2. **What fields win in a merge?** → Target's fields by default; user can override per field before committing.
3. **Soft-deleted records?** → Don't show deleted records as duplicates. Keep separation clear.

**Future Impacts:**

- Sprint 16 (Import) should use duplicate detection to warn on bulk import
- Sprint 19 (Workflows) might auto-trigger on duplicate detection
- Sprints 21+ might need to re-enrich merged records

**Interview Questions:**

1. Why is merge not reversible?
2. How do you handle merging a Contact that has conflicting Deals?
3. What's the rule-based matching strategy?
4. How do you test merge correctness without manual inspection?

---

### Sprint 19: Workflow Engine V2

**Goal:** Workflow orchestration with webhooks and 3rd-party integrations (Zapier, Make).

**Scope:**

- **Backend:**
  - `Workflow` schema: name, trigger, conditions, actions (sequence of steps)
  - Triggers: `deal.created`, `deal.moved`, `deal.won`, `contact.created`, `contact.updated`, custom
  - Actions: `send_email`, `create_task`, `update_deal`, `call_webhook`, `send_notification`, `trigger_ai`
  - Conditions: simple if/then (deal value > $X, contact has tag Y, etc.)
  - `POST /workflows` (CRUD)
  - `POST /workflows/:id/test` (dry-run a workflow against a record)
  - `POST /webhooks/:id/register` (register an external webhook endpoint)

- **Frontend:**
  - Visual workflow builder (drag-and-drop nodes: Trigger → Condition → Action → End)
  - Test workflow UI (pick a Contact/Deal, run the workflow, show results)
  - Webhook management (register endpoints, see delivery history)

- **Database:**
  - `Workflow` table
  - `WorkflowExecution` table (audit: what ran, when, result)
  - `WebhookEndpoint` table (URL, events, retry policy, last success/failure)

**Architectural Implications:**

- **Event-driven internally:** Workflows are triggered by internal events (Deal.moved, Contact.created). The same event bus that triggers workflows can power future Slack/Discord notifications or async jobs.
- **Declarative, not code:** A workflow is data (a directed graph of steps), not code. Executing a workflow is interpreting that graph.
- **Webhooks are a special action:** A webhook call (HTTP POST to an external endpoint) is one kind of workflow action, not a separate subsystem.
- **Graceful degradation:** A failed webhook action doesn't block the workflow; it's logged and optionally retried per configuration.

**Risks & Decisions:**

1. **Synchronous vs. asynchronous execution?** → Start with **synchronous** (execute on trigger, block until done). Async (queue + background job) comes in Final Phase A with Redis. Simpler now, performant later.
2. **Workflow limit per Organization?** → Set a practical limit (100 workflows) to prevent abuse without blocking legitimate use.
3. **Conditional logic depth?** → Start with simple AND/OR; complex nested conditions can wait.

**Future Impacts:**

- Final Phase A (Production Hardening) will move workflows to async + queue
- Sprint 20 (AI Governance) might rate-limit workflow AI actions
- Sprint 23 (Multi-channel) might add SMS sending as a workflow action

**Interview Questions:**

1. Why not use a visual workflow library like React Flow for the UI?
2. How do you handle circular dependencies (Workflow A triggers Workflow B triggers Workflow A)?
3. What's the retry policy for failed webhook deliveries?
4. How do you test a complex workflow without running it against real data?

---

### Sprint 20: AI Governance

**Goal:** Token budgets, usage tracking, rate limiting, and approval workflows for AI features.

**Scope:**

- **Backend:**
  - `AIUsageLog` table: tracks every AI call (template, tokens in/out, cost, provider, execution time)
  - Organization quotas: `Organization.aiMonthlyTokenBudget`, `aiCallsPerMinute`, etc.
  - Middleware: check quota before allowing AI request to proceed
  - Admin API: view usage, set quotas
  - Draft mode: AI responses require human approval before being sent (config per workspace)
  - Rate limiting per Organization (not just per IP)

- **Frontend:**
  - AI Governance dashboard (usage this month, quota remaining, cost projection)
  - Settings: set monthly budget, enable/disable draft mode per feature
  - Usage history: filter by feature, date, cost

- **Database:**
  - `AIUsageLog` table (organization_id, template_id, tokens_in, tokens_out, cost_usd, provider, duration_ms, created_at)
  - Add fields to `Organization`: aiMonthlyTokenBudget, aiCallsPerMinute, draftModeEnabled

**Architectural Implications:**

- **Logging at the AI Service boundary:** Every call through `AiService` is logged before execution (not after) so even failed calls are tracked.
- **Graceful degradation over quota:** If an Organization exceeds its quota, AI features degrade to "unavailable" (same as when provider is down), not an error.
- **Draft mode as a workflow checkpoint:** An AI-generated summary or email can be locked in draft mode, requiring explicit approval before being visible or sent.
- **Shared responsibility:** Organization sets the budget, Developer Mode shows the consumption, AI Service enforces it.

**Risks & Decisions:**

1. **Cost calculation:** How do you estimate cost if you don't know the pricing model? → Use provider's own published pricing (OpenAI's token calculator, etc.). Configurable in Developer Mode.
2. **Retroactive quota enforcement?** → No. Once a request is approved (quota checked), it runs to completion, even if quota is exceeded mid-request. Only the next request is blocked.
3. **Usage retention:** How long to keep usage logs? → 90 days by default (configurable); older logs are archived/deleted per retention policy.

**Future Impacts:**

- Sprint 21 (AI Enrichment) will be rate-limited by this
- Sprints 22+ (CPQ, etc.) will consume this quota
- Final Phase A will add persistent dashboards for cost tracking

**Interview Questions:**

1. Why log before execution rather than after?
2. How do you handle in-flight requests when quota is exceeded mid-stream?
3. What happens to scheduled/recurring AI operations (e.g., nightly enrichment) if quota is hit?
4. How does draft mode differ from the existing "AI feature failure" state?

---

### Sprint 21: AI Enrichment

**Goal:** Auto-enrich Contacts and Companies with public data and AI-generated insights.

**Scope:**

- **Backend:**
  - `POST /contacts/:id/enrich` (enriches from public data APIs, AI analysis, or both)
  - `POST /companies/:id/enrich` (same)
  - Enrichment sources:
    - Domain-based lookup (company website → industry, headcount, funding, social links)
    - Email-based lookup (contact email → company, role, confidence)
    - AI-based analysis (LLM reads existing data, suggests missing fields)
  - Configurable sources in Developer Mode (enable/disable each)
  - Enrichment result is upserted into custom fields or overwrite existing fields (user choice)

- **Frontend:**
  - Enrich button on Contact/Company detail
  - Enrich results modal (show what changed, accept/reject per field)
  - Bulk enrich UI (select contacts, enrich all, show results)
  - Enrichment history (what was enriched when)

- **Database:**
  - `EnrichmentResult` table (contact_id or company_id, source, result jsonb, applied_at)
  - No schema change to Contact/Company themselves

**Architectural Implications:**

- **Pluggable enrichment sources:** Each source (domain lookup, email lookup, AI) is its own provider, similar to AI providers. Easy to add new sources.
- **Respects Sprint 20 quotas:** Enrichment AI calls count against the Organization's token budget.
- **Respects Sprint 20 approval mode:** Enrichment results can require approval before being written.
- **Safe upsert:** Enrichment never overwrites a user-entered value unless explicitly approved; it fills empty fields first.

**Risks & Decisions:**

1. **Which enrichment sources to integrate?** → Start with domain lookup (Clearbit-like, public data) and AI (free, reuses existing model). Email lookup and additional paid sources come later.
2. **Enrichment trigger:** On-demand only (button click) or automatic on Contact creation? → **On-demand** for MVP. Automatic (async, via Workflow) comes in Final Phase A.
3. **Rate limiting:** Each enrichment call consumes quota. Set practical limits (max 10 enrichments/second per Organization).

**Future Impacts:**

- Sprint 19 (Workflows) can trigger enrichment
- Sprint 20 (AI Governance) rate-limits enrichment
- Final Phase A will add async/scheduled enrichment
- Sprints 22+ might use enriched data for CPQ, etc.

**Interview Questions:**

1. How do you prevent enrichment from overwriting good user data?
2. What's the schema for enrichment results?
3. Why on-demand enrichment first, not automatic?
4. How do you handle enrichment failures (API unreachable)?

---

### Sprint 22: CPQ (Configure, Price, Quote)

**Goal:** Quote and proposal generation from Deals.

**Scope:**

- **Backend:**
  - `Quote` schema: deal_id, items (product, qty, price, discount), total, currency, template_id, created_at
  - `QuoteTemplate` schema: name, html_template with placeholders ({{customer}}, {{items}}, {{total}}, etc.)
  - `POST /deals/:id/quotes` (create a quote from a deal)
  - `GET /deals/:id/quotes` (list quotes for a deal)
  - `PATCH /quotes/:id` (edit quote items/prices)
  - `POST /quotes/:id/send` (email the quote to a contact — may require Draft Mode approval from Sprint 20)
  - Quote templates in Developer Mode (CRUD)
  - `GET /quotes/:id/pdf` (export quote as PDF for download/email)

- **Frontend:**
  - Quote builder (pick items, set prices, apply discounts)
  - Quote preview (renders template with data)
  - Quote list on Deal detail
  - Email quote modal (recipient, custom message, send)

- **Database:**
  - `Quote` table
  - `QuoteTemplate` table
  - `QuoteLineItem` table (quote_id, product_name, qty, unit_price, discount_pct, total)

**Architectural Implications:**

- **Quote as a Deal artifact:** A Quote is not a first-class entity; it's a view/snapshot of a Deal's financials at a point in time.
- **Template-driven rendering:** Quote layout is configurable via templates (HTML), not hard-coded. Enables white-labeling.
- **PDF as a downstream feature:** Quote → HTML rendering → PDF (via Puppeteer or similar). PDF is read-only, email-friendly.
- **Graceful degradation:** Quote generation doesn't depend on AI (though AI could enhance it; see below).

**Risks & Decisions:**

1. **Product catalog?** → Out of scope. This sprint assumes ad-hoc quoting (manual item entry). A future "Product Catalog" feature would auto-populate quotes.
2. **Multi-currency?** → Support but don't auto-convert; user picks currency when creating quote.
3. **Discount strategy:** Flat discount on total, or per-line-item? → Per-line-item is more flexible; can be aggregated to total.

**Future Impacts:**

- Sprint 23 (Multi-channel) might add SMS notification of quote
- Final Phase B (UI/UX) will polish the quote builder
- A future "Proposal" feature (richer than Quote) might reuse this infra

**Interview Questions:**

1. Why is a Quote a Deal artifact, not a first-class entity?
2. How do you handle quote versioning (customer asks for changes, what happens to old quote)?
3. What's the PDF generation strategy (client-side vs. server-side)?
4. How does quote language/localization work with templates?

---

### Sprint 23: Multi-channel Communication

**Goal:** Expand communication beyond email to SMS and WhatsApp.

**Scope:**

- **Backend:**
  - `Communication` schema: type (EMAIL | SMS | WHATSAPP), contact_id, content, delivery_status, sent_at
  - Providers: Twilio (SMS + WhatsApp), or separate providers per channel
  - `POST /communications/sms` (send SMS to contact)
  - `POST /communications/whatsapp` (send WhatsApp to contact)
  - `GET /communications` (timeline of all communications, all channels)
  - Credential storage (Twilio API key, etc.) encrypted, per-Organization

- **Frontend:**
  - Communication compose modal (pick channel: Email | SMS | WhatsApp)
  - SMS/WhatsApp preview (character count, markup preview)
  - Communication history (Contact detail shows all communications, not just email)

- **Database:**
  - New `Communication` table (or extend `Activity` to include channel type)
  - Add `twilioAccountSid`, `twilioAuthToken` to Organization (encrypted)

**Architectural Implications:**

- **Communication as a channel-agnostic concept:** A message to a Contact can be Email, SMS, or WhatsApp. Same API surface, different delivery mechanism.
- **Provider abstraction:** Like AI Providers, communication channels are pluggable. Twilio today, other providers tomorrow.
- **Credentials per Organization:** Each org brings its own Twilio account. Keeps deployment flexible (fork can use their own account).
- **Audit trail:** Every communication is logged (Activity or Communication record), channel tracked.

**Risks & Decisions:**

1. **Which channels to start with?** → SMS + WhatsApp (Twilio handles both). Email already exists.
2. **Delivery status tracking:** Some messages may fail. How long to retry? → Synchronous attempt first; if it fails, log and surfaceto user. Async retry in Final Phase A.
3. **Consent/compliance:** SMS/WhatsApp have regulatory requirements (TCPA, etc.). → Document these in deployment guide; assume user has obtained consent per jurisdiction.

**Future Impacts:**

- Sprint 19 (Workflows) can trigger SMS/WhatsApp sends
- Sprint 24 (Real-time) might add live SMS/WhatsApp inbox
- Final Phase A will add async delivery + retry

**Interview Questions:**

1. Why extend Communication rather than making SMS/WhatsApp Activities?
2. How do you handle international SMS/WhatsApp (country codes, format)?
3. What's the user experience for message compose across channels?
4. How do you manage Twilio credentials securely per Organization?

---

### Sprint 24: Real-time Infrastructure

**Goal:** WebSocket support for live updates (deal board, notifications, chat).

**Scope:**

- **Backend:**
  - WebSocket server (Socket.io or native WebSocket, integrated into Express)
  - Live events: deal moved, contact updated, notification sent, message arrived
  - Broadcast to connected clients in the same Organization
  - `authenticated_user_id` scoping (user sees only their Organization's data)
  - Graceful fallback to polling if WebSocket unavailable

- **Frontend:**
  - WebSocket client library setup
  - Live updates on deal board (card moves instantly when another user moves it)
  - Live notifications (new notification appears without refresh)
  - Live chat messages
  - Offline detection + reconnect UI

- **Database:**
  - No schema change (WebSocket is just a transport layer for existing data)

**Architectural Implications:**

- **WebSocket is a thin transport layer:** Business logic doesn't change; services still emit events, which are now broadcast over WebSocket in addition to HTTP.
- **Backward compatibility:** Clients that don't support WebSocket still work via polling (slower, but functional).
- **Organization-scoped subscriptions:** A WebSocket connection is tied to a user and an Organization; they receive events only for their Organization's data.
- **Stateless server:** WebSocket connections don't require server-side session state (JWT verifies caller); scaling out still works (with a message broker like Redis Pub/Sub for multi-instance broadcasts, in Final Phase A).

**Risks & Decisions:**

1. **Socket.io vs. native WebSocket?** → **Socket.io** (handles fallback to polling, reconnection logic, namespace support). More overhead but much better UX.
2. **Sync strategy for stale clients:** If a user goes offline and misses events, how do they catch up? → On reconnect, client fetches fresh state (re-query the resource). No event replay.
3. **Message broker for multi-instance?** → Deferred to Final Phase A (start with in-process events, scale up with Redis Pub/Sub later).

**Future Impacts:**

- Sprints 23+ (multi-channel communication) gain live inbox via WebSocket
- Final Phase A (Production Hardening) adds Redis Pub/Sub for multi-instance
- Future collaboration features (live editing, co-presence) build on this infra

**Interview Questions:**

1. Why Socket.io over raw WebSocket?
2. How do you prevent WebSocket connections from accumulating memory over time?
3. What happens when a user is in two browser tabs? Do both get messages?
4. How do you test WebSocket behavior in unit/integration tests?

---

### Sprint 25: Enterprise Authentication

**Goal:** SSO/SAML/OIDC support for Enterprise self-hosted deployments.

**Scope:**

- **Backend:**
  - `POST /auth/sso/authorize` (initiate SSO flow)
  - `POST /auth/sso/callback` (handle SAML/OIDC assertion)
  - SAML 2.0 support (SimpleSAMLphp or similar)
  - OIDC support (generic provider, tested with Okta/Azure AD)
  - JIT (Just-In-Time) provisioning: first-time SSO login creates the user if they don't exist
  - Group/role mapping: SAML/OIDC groups map to Organization roles (Admin, Member, etc.)
  - Organization selection screen (if user belongs to multiple Orgs via SSO)

- **Frontend:**
  - SSO login button on login page
  - Organization picker if user is in multiple Orgs

- **Database:**
  - Add `ssoProvider`, `ssoProviderId` (unique handle from provider) to User
  - Add `ssoEnabled`, `samlMetadata` to Organization settings

**Architectural Implications:**

- **SSO is optional:** Email/password login still works; SSO is an additional path for Enterprise deployments.
- **JIT provisioning is safe:** New user created on first SSO login, with minimal permissions (Member role by default).
- **Group mapping is configurable:** Admin sets up which SAML/OIDC groups map to which CRM roles; no code changes required.
- **Graceful fallback:** If SSO fails, user can still log in via email/password (if that's enabled).

**Risks & Decisions:**

1. **Which providers to support?** → Generic SAML 2.0 + generic OIDC. Tests with Okta and Azure AD. Okta and Azure handle 80% of enterprise SSO requests.
2. **Group/role mapping:** Hard-coded initially? → **Configurable in Developer Mode:** admin uploads a mapping (SAML group name → CRM role). No code required.
3. **Email verification on SSO login?** → Skip email verification for SSO logins (the provider has already verified identity). Regular email/password logins still verify.

**Future Impacts:**

- Final Phase A might add audit logging for SSO events
- Future enterprise features might require SSO (e.g., auto-provisioning teams per SAML group)

**Interview Questions:**

1. Why support both SAML and OIDC, not just OIDC?
2. What's the JIT provisioning flow if a new SSO user arrives?
3. How do you handle SSO group/role changes (user promoted in AD, what happens in CRM)?
4. How do you test SAML/OIDC flows without a real provider?

---

### Sprint 26: Source Code Productization

**Goal:** Package and ship AgentCRM as a commercial/open-source product.

**Scope:**

- **Documentation:**
  - Deployment guide (Docker Compose, managed Postgres, Vercel for frontend)
  - Customization guide (white-labeling, custom fields, adding features)
  - Upgrade guide (how to pull upstream changes without merge conflicts)
  - API documentation (OpenAPI spec, generated from code)
  - Contributing guide (for open-source contributors)

- **Licensing:**
  - Choose a license (MIT recommended for maximum forkability, AGPL if stronger copyleft desired)
  - Add license headers to all source files
  - Document any third-party dependencies and their licenses

- **Update Mechanism:**
  - Version tagging (semantic versioning: v1.0.0, v1.1.0, etc.)
  - Changelog (per-version, what changed, breaking changes called out)
  - Git workflow docs (how to merge upstream into a fork without conflicts)

- **Distribution:**
  - GitHub release artifacts (source tarball, Docker image)
  - npm package for shared types (`@agentcrm/types`)
  - Docker image on Docker Hub / GitHub Container Registry
  - Starter kit template on GitHub (use this as a template, one click to generate new repo)

- **Artifact & Delivery:**
  - License file (LICENSE)
  - CHANGELOG.md
  - DEPLOYMENT.md
  - CUSTOMIZATION.md
  - Dockerfile for production (multi-stage, optimized)
  - docker-compose.yml for local dev (version-pinned)

**Architectural Implications:**

- **No breaking architectural changes:** Sprints 1–25 have established all patterns. This sprint is about packaging and docs, not new features.
- **Forkability is the success metric:** The easier it is to fork and customize without touching code, the more successful this sprint is.
- **Maintenance burden:** Establish a release cadence (monthly, quarterly) and communicate it clearly so forks know when to sync.

**Risks & Decisions:**

1. **License choice:** MIT is most permissive; AGPL has stronger copyleft. → **MIT** for maximum fork-ability (aligns with product vision). If strong copyleft is desired, AGPL is the alternative.
2. **Version naming:** SemVer vs. date-based? → **SemVer** (v1.0.0, v1.1.0, v2.0.0). Clearer for forks to understand impact of updating.
3. **Breaking change policy:** When is it OK to break compatibility? → Major version bump (v1 → v2) only. Minor versions (v1.0 → v1.1) are additive, no breaking changes.

**Future Impacts:**

- Post-launch, community forks will surface real customization needs → Sprint 27 (future) would address top requests
- Maintenance budget: expect to invest ~20% engineering time in supporting forks and community issues

**Interview Questions:**

1. Why MIT over AGPL?
2. How do you communicate breaking changes to fork maintainers?
3. What's the upgrade path for a fork that has local changes?
4. How do you version the database schema for upgrades?

---

## Final Phases A & B

### Final Phase A: Production Hardening

**Goal:** Make the codebase production-grade, not just a starter kit.

**Scope:**

- **CI/CD:** GitHub Actions pipeline (lint, type-check, test, build, deploy)
- **Testing:** Core flow test coverage (>70%), test utilities for common patterns
- **Docker:** Multi-stage Dockerfile, optimized images for frontend and backend
- **Database:** Migrations, seed scripts, backup/restore tooling
- **Monitoring:** Structured logging (JSON), error tracking (Sentry), AI cost dashboard
- **Security audit:** Penetration testing, dependency scanning, secrets scanning
- **Performance:** Database indexes, query optimization, caching (Redis for sessions, rate-limit counters)
- **Scaling:** Load testing, multi-instance support with message broker (Redis Pub/Sub)

**Key Decisions:**

- **Testing:** Focus on integration tests (Services + Repositories) and API tests, not unit tests of individual functions.
- **Monitoring:** Structured logs → JSON, indexed by correlation ID. Sentry for error tracking. Custom dashboard for AI usage/cost.
- **Caching:** Redis for rate-limit counters, session store (if moving from JWT-only), and Pub/Sub for multi-instance WebSocket.
- **Performance targets:** <1.5s for core CRUD views (contact list, pipeline board) with 10k+ records.

### Final Phase B: UI/UX Redesign

**Goal:** Polish the interface to production quality.

**Scope:**

- **Design system:** Comprehensive component library (extend shadcn/ui), Figma design tokens
- **Responsive design:** Mobile-first, tablet support, desktop-optimized
- **Animations:** Micro-interactions (button hover, transition between pages, loading states)
- **Empty states:** Engaging, helpful empty screens (no contacts, no deals, etc.)
- **Loading states:** Skeleton screens, progress indicators
- **Accessibility:** WCAG 2.1 AA compliance, keyboard navigation, screen reader support
- **Branding:** Customizable color scheme, logos, typography via config
- **Landing page:** Marketing site introducing AgentCRM, deployment options, community links
- **Onboarding:** First-run wizard, interactive tutorial

**Key Decisions:**

- **Component library:** Extend shadcn/ui; no competing UI framework. Consistency across app.
- **Animations:** Subtle, <300ms (fast, not distracting). Use CSS transitions and Framer Motion sparingly.
- **Branding:** All colors/logos are CSS variables + environment config, zero code changes for white-labeling.
- **Accessibility:** Audit with automated tools (axe, Lighthouse) and manual testing. A11y is not an afterthought.

---

## Cross-Sprint Architectural Patterns

### Pattern 1: Event-Driven Side Effects

**Established in:** Sprints 1–13 (Activities, Deals)
**Reinforced in:** Sprints 14 (Notifications), 19 (Workflows), 24 (Real-time)

When a core entity changes (Deal moved, Contact created, etc.), a domain event is emitted. Subscribers listen and react:

```
Service.moveDeal(dealId, stageId)
  ├─ update deal in repository
  ├─ derive status fields
  └─ emit Event.DEAL_MOVED
      ├─ subscriber: create Activity
      ├─ subscriber: check if Notification needed
      ├─ subscriber: trigger Workflows
      └─ subscriber: broadcast WebSocket update
```

Benefits:

- Core logic (move deal) is decoupled from side effects (notifications, workflows)
- New side effects (e.g., Slack notification) are added by subscribing, not editing core logic
- Side effect failures don't block the core operation
- Graceful degradation: if Workflows fail, deal still moves

### Pattern 2: Graceful Degradation of AI Features

**Established in:** Sprints 6–13
**Reinforced in:** Sprints 15, 20, 21, 22, 23

Every AI feature has a fallback path:

```
GET /ai/summaries/contact/:id

if (aiIsConfigured && aiIsReachable && quotaNotExceeded) {
  return { status: "ok", summary: {...}, model: "..." }
} else {
  return { status: "unavailable", message: "AI summary unavailable." }
}
```

The CRM never blocks on AI. A Contact can be created, moved, updated with AI completely down.

### Pattern 3: Organization Scoping at the Repository Layer

**Established in:** Sprint 2 (Auth)
**Reinforced in:** Every sprint

Every Repository method enforces Organization scoping before querying:

```typescript
async findOne(id: string, organizationId: string) {
  return this.prisma.contact.findUniqueOrThrow({
    where: { id, organizationId },
  })
}
```

Organization ID comes from the authenticated JWT, never from client input. A repository call without scoping is a code review rejection.

### Pattern 4: Validation at the API Boundary

**Established in:** Sprint 2 (Auth)
**Reinforced in:** Every sprint

DTO validation happens in the Controller, before the Service ever sees the data. No surprises in the Service layer:

```typescript
@Post()
@Validate()
async create(@Body() dto: CreateContactDto) {
  return this.service.createContact(dto)
}
```

### Pattern 5: Provider Abstraction for Swappability

**Established in:** Sprint 6 (AI Architecture)
**Reinforced in:** Sprints 7–13, Sprint 23 (Communication Channels)

Every external integration (AI provider, communication channel, enrichment source) sits behind an interface:

```typescript
interface AIProvider {
  complete(request: AIRequest): Promise<AIResponse>;
  embed(request: EmbedRequest): Promise<EmbedResponse>;
}

interface CommunicationProvider {
  send(message: Message): Promise<SendResult>;
}
```

Provider choice is configuration, not code. New providers are added by implementing the interface and registering it, never by editing existing code.

---

## Metrics for Success

### Architectural Health (per Sprint)

1. **Modularity:** New feature is isolated to its own feature module (or extends existing module cleanly, no circular dependencies)
2. **Layering:** Controllers don't call Repositories; Services don't know about HTTP; Repositories don't duplicate business logic
3. **AI abstraction:** No new code calls a provider SDK directly; all AI goes through AiService
4. **Testing:** Core flows have >70% integration test coverage; new features don't regress existing tests
5. **Documentation:** New endpoint is documented (inline + README), new AI feature is documented (prompt templates, behavior), new config is documented (Developer Mode)

### Forkability (per Sprint)

1. **Zero hardcoding:** No product name, colors, logos, endpoints hard-coded; all via environment/config
2. **Module independence:** Can a fork delete this sprint's feature without breaking anything else? (Should be yes)
3. **Upgrade path:** Can a fork merge upstream changes without major conflicts? (Should be yes)
4. **Customization guide:** Documentation exists showing how to extend/modify this feature without touching core code

### Performance (per Sprint)

1. **Query efficiency:** New DB queries use indexes; no N+1 queries
2. **Response time:** Core CRUD views stay <1.5s median
3. **Memory footprint:** No obvious leaks or runaway allocations under normal load
4. **Graceful degradation:** If an external service (AI, enrichment, webhook) is slow/down, core API responds normally

---

## Risk Mitigation

### Risk 1: Feature Creep

**Mitigation:** Strictly define scope per sprint (what's in, what's out). Cap-off future ideas in a Future Scope section of each sprint prompt. Reject "nice to have" during implementation.

### Risk 2: Architectural Debt Accumulating

**Mitigation:** During review of each sprint's completion:

- Ask: "Does this sprint introduce new layer boundaries we haven't established?"
- Ask: "Is this sprint's error handling consistent with prior patterns?"
- Ask: "Does this sprint's test coverage match or exceed prior sprints?"
- Reject if answers are no.

### Risk 3: Rework Due to Missed Dependencies

**Mitigation:** Before generating a sprint prompt, review what changes are needed in prior sprints' code:

- Do existing Repositories need new query methods?
- Do existing DTOs need new fields?
- Do existing Services need new public methods?
  Document these as "Prerequisites" in the sprint prompt.

### Risk 4: Multi-Instance Scaling Surprises

**Mitigation:** Defer multi-instance infrastructure (Redis, load balancer) to Final Phase A, but design for it from the start:

- No server-side session state (use JWT)
- No in-process caches (use Redis later)
- No in-process message queues (use Redis Pub/Sub later)
- Stateless by default

### Risk 5: AI Cost Runaway

**Mitigation:** Sprint 20 (AI Governance) puts hard limits in place. Configure conservatively (low monthly token budget by default). Document cost implications in deployment guide.

---

## Timing Estimate

**Sprints 15–26:** 12 sprints × 2 weeks each = ~24 weeks (~6 months)

**Final Phase A:** 2–3 months (depends on deployment target: Docker + local Postgres is simpler than multi-cloud + Kubernetes)

**Final Phase B:** 1–2 months (UI/UX polish + design system; can be parallel with Phase A)

**Total:** ~12–13 months from Sprint 14 (Notifications, currently building) to shipping v1.0

---

## Conclusion

Sprints 15–26 deliver a production-ready, commercially viable AI-native CRM starter kit. Each sprint builds on established architectural patterns (modular organization, layered design, AI abstraction, graceful degradation) and prioritizes forkability and maintainability above feature breadth.

The roadmap respects dependencies (data model extensibility first, then integrations, then vertical-specific features), avoids rework, and maintains the core thesis: a codebase that is learnable, customizable, and production-grade from the first line.
