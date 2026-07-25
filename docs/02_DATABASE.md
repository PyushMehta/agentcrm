# AgentCRM — Database Design

**Document Owner:** Engineering
**Status:** Draft v1.0
**Last Updated:** 2026-07-24
**Stack:** PostgreSQL · Prisma ORM · Express.js · JWT · LangGraph · OpenAI/Claude · pgvector (future)

> **Scope note:** This document describes the database **conceptually** — entities, relationships, and design rationale. It intentionally contains no SQL, no Prisma schema, and no migrations. Those live in code and are expected to evolve; this document explains _why_ they're shaped the way they are, and should stay stable even as exact column names change. See [01_PRD.md](01_PRD.md) for product context and [09_SECURITY.md](09_SECURITY.md) for the full security model.

---

## 1. Database Philosophy

AgentCRM's schema is designed around one central fact: this is not a CRM with AI features added to it — it's an AI-native system where the database is the shared source of truth that both a human UI and an AI agent read and write against. That constraint shapes every decision below more than "CRM best practice" does.

**Scalability.** Every tenant-scoped entity is designed to partition cleanly by organization from day one, even though the MVP runs a single shared Postgres instance. Nothing in the model assumes a single-tenant deployment, so the same schema scales from "one founder's Docker Compose instance" to "thousands of workspaces on managed Postgres" without a redesign — only infrastructure changes (read replicas, partitioning, connection pooling).

**Multi-tenancy.** Isolation is not a feature bolted on top of the schema — it's the schema's organizing principle. Almost every table exists _underneath_ an Organization, not alongside it. A developer should never be able to write a query that accidentally spans tenants by forgetting a `WHERE` clause; the schema is shaped so that the natural, easy way to query is also the safe way.

**AI-readability.** Because AI agents (via LangGraph, tool calling, and RAG) are first-class consumers of this data — not just humans through a UI — entities are kept structured, well-named, and low-ambiguity rather than optimized purely for storage efficiency. A model reasoning over "what tools can I call" or "what does this Contact look like" should be able to work from clean, self-describing relationships rather than overloaded free-text blobs. Where flexibility is needed (custom fields, metadata), it's isolated into explicit structured extension points rather than smeared across core columns.

**Extensibility.** AgentCRM is a starter kit meant to be forked into recruitment CRMs, agency CRMs, real estate CRMs, and more (see [Future Expansion](#11-future-expansion)). The core entities are deliberately generic (Contact, Company, Deal) rather than sales-specific, with metadata and custom-field extension points doing the vertical-specific work — so forks customize the _data inside_ the model, not the model itself.

**Normalization, pragmatically applied.** The schema is normalized to at least 3NF for transactional/CRM data (Contacts, Deals, Pipelines) to protect data integrity and avoid update anomalies. AI and audit data — which is append-only, high-volume, and read in bulk rather than joined heavily — favors a flatter, denormalized shape (e.g., an AI Message stores its own token/cost/latency figures rather than joining out to three lookup tables) because write-once, read-many data doesn't benefit from normalization the way mutable business data does.

**Performance as a first-class concern.** Every entity below is designed with its dominant access pattern in mind — "list deals in a pipeline," "get a contact's full activity timeline," "paginate audit logs" — rather than modeled in the abstract and indexed as an afterthought. See [Performance](#9-performance) for specifics.

---

## 2. Core Entities

Entities are grouped by function. Every entity in the **CRM Core**, **AI & Agent Layer**, and **Platform & Operations** groups is tenant-scoped (belongs to an Organization, directly or transitively) unless noted otherwise.

### Identity & Access

| Entity                   | Purpose                                                                                                                                                                                                                                             |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Users**                | A person who can authenticate into AgentCRM. A User is a platform-level identity — the same person can belong to multiple Organizations (e.g., an agency contractor working across clients).                                                        |
| **Organizations**        | The tenant boundary. Every workspace is an Organization. All CRM data, AI data, and settings live underneath one.                                                                                                                                   |
| **Organization Members** | The join between Users and Organizations, carrying the membership-specific state (which Role the user holds _in that org_, invitation status, joined date). A User has one Organization Member row per Organization they belong to.                 |
| **Roles**                | A named collection of permissions within an Organization (e.g., Admin, Manager, Rep, Read-only). MVP ships fixed roles; Roles exist as their own entity so custom roles are additive later, not a redesign.                                         |
| **Permissions**          | Granular, named capabilities (e.g., "delete deal," "manage billing," "view all contacts") that Roles are composed of. Modeled separately from Roles so permission checks are explicit and auditable rather than string-matching role names in code. |
| **API Keys**             | Long-lived credentials scoped to an Organization (and optionally a subset of Permissions) that let external systems and scripts authenticate to the REST API without a user session.                                                                |

### CRM Core

| Entity              | Purpose                                                                                                                                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Contacts**        | A person the Organization has a relationship with — a lead, prospect, or customer. The most frequently referenced entity in the schema; almost everything else (Deals, Activities, Notes, Tasks) hangs off a Contact.          |
| **Companies**       | An organization the Contact works for or represents. Contacts optionally belong to a Company; Companies aggregate multiple Contacts.                                                                                           |
| **Deals**           | An in-progress or closed opportunity tied to a Contact (and typically a Company). Deals move through Pipeline Stages and carry the value the business cares about tracking (amount, expected close, status).                   |
| **Pipelines**       | A named, ordered set of Stages representing a sales (or sales-like) process. An Organization can define more than one Pipeline for different motions (net-new sales vs. renewals), though MVP ships one default Pipeline.      |
| **Pipeline Stages** | An ordered step within a Pipeline (e.g., "Qualified," "Proposal Sent," "Closed Won"). Deals reference a Stage, not a free-text status string, so stage transitions are structured and reportable.                              |
| **Tasks**           | A discrete, assignable to-do tied to a Contact, Deal, or standalone — carries a due date, assignee, and completion state.                                                                                                      |
| **Activities**      | The append-only timeline entry — every meaningful event on a Contact or Deal (call logged, email sent, stage changed, note added, AI action taken) generates an Activity so the record has one unified, chronological history. |
| **Notes**           | Free-text, human-authored commentary attached to a Contact, Company, or Deal. Distinct from Activities (system-generated timeline events) and from AI Messages (structured conversational data).                               |
| **Tags**            | A lightweight, user-defined label applicable to Contacts, Companies, or Deals for ad hoc segmentation, independent of the more structured Pipeline/Stage model.                                                                |
| **Files**           | An uploaded attachment (document, image, export) associated with a Contact, Deal, or Note. Stores metadata and a pointer to blob storage — binary content itself is never stored in Postgres.                                  |

### AI & Agent Layer

| Entity               | Purpose                                                                                                                                                                                                                                                          |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AI Chats**         | A single conversation session between a user and the AI agent (e.g., "Ask your CRM," or the Developer Mode Playground). The durable, queryable record of a conversation — see [AI Data](#7-ai-data) for why this is distinct from LangGraph's own runtime state. |
| **AI Messages**      | One turn within an AI Chat — either the user's input or the model's response — along with the operational metadata (model used, tokens, latency, cost) needed for observability and billing.                                                                     |
| **Tool Executions**  | A record of a single function/tool call made by the AI agent during a message turn — which tool, what arguments, what it returned, and whether it succeeded. This is what powers the Developer Mode Function Calling Explorer.                                   |
| **Prompt Templates** | A named, versioned system prompt used by an AI feature (summarization, chat, drafting). Editable via Developer Mode's Prompt Management without a code deploy; AI Messages reference the template version that produced them for reproducibility.                |

### RAG Layer (Future)

| Entity                  | Purpose                                                                                                                                                                                                                                                           |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Documents**           | A source document ingested for retrieval-augmented generation (an uploaded file, a synced knowledge base article, a CRM export). Deliberately modeled as its own entity, not a File attachment — see [RAG Data](#8-rag-data).                                     |
| **Document Chunks**     | A Document split into retrieval-sized segments, preserving order and source offset back to the parent Document.                                                                                                                                                   |
| **Embeddings (future)** | A vector representation of a Document Chunk, stored via `pgvector` once introduced, used for similarity search during retrieval. Modeled as its own entity (rather than a column on Chunks) so re-embedding with a new model doesn't require mutating chunk data. |

### Platform & Operations

| Entity            | Purpose                                                                                                                                                                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Audit Logs**    | An immutable, append-only record of every security- and business-relevant action taken in the system, by a human or the AI agent. See [Audit Logs](#6-audit-logs).                                                                                                              |
| **Notifications** | An in-app (and future email/push) alert delivered to a User — task due, deal assigned, AI action requiring review, etc.                                                                                                                                                         |
| **Webhooks**      | An Organization-configured outbound endpoint plus the set of events it subscribes to (deal stage changed, contact created, etc.), used to integrate with external systems.                                                                                                      |
| **Settings**      | Organization-level configuration that isn't a distinct entity in its own right — white-label branding, default Pipeline, AI model preferences, feature flags. Kept as structured key/value scoped to an Organization rather than scattered boolean columns across other tables. |

---

## 3. Relationships

At the top of every relationship chain sits the Organization. Conceptually:

```
Organization
   │
   ├── has many → Organization Members ── references → Users
   │                    │
   │                    └── has one → Role ── composed of → Permissions
   │
   ├── has many → Contacts
   │                 ├── optionally belongs to → Company
   │                 ├── has many → Deals
   │                 ├── has many → Activities, Notes, Tasks, Files
   │                 └── has many → Tags (many-to-many)
   │
   ├── has many → Companies
   │                 └── has many → Contacts
   │
   ├── has many → Pipelines
   │                 └── has many → Pipeline Stages (ordered)
   │                                     └── referenced by → Deals
   │
   ├── has many → Deals
   │                 ├── belongs to → Contact
   │                 ├── optionally belongs to → Company
   │                 ├── belongs to → Pipeline Stage
   │                 └── has many → Activities, Notes, Tasks, Files
   │
   ├── has many → AI Chats
   │                 └── has many → AI Messages (ordered)
   │                                     ├── may reference → Prompt Template (version used)
   │                                     └── has many → Tool Executions
   │
   ├── has many → Documents (future / RAG)
   │                 └── has many → Document Chunks
   │                                     └── has one → Embedding (future)
   │
   ├── has many → API Keys
   ├── has many → Webhooks
   ├── has many → Notifications (targeted at a User within the org)
   ├── has one  → Settings
   └── has many → Audit Log entries (every action above writes one)
```

**How to read this in practice:**

- **Organization → Users** is many-to-many, mediated by Organization Members, because a person can work across multiple tenants.
- **Contact → Company** is many-to-one and optional — not every Contact represents a company relationship (e.g., an individual consumer).
- **Deal → Contact** is many-to-one; a Contact can have multiple Deals over its lifetime (repeat business), but a Deal has exactly one primary Contact.
- **Deal → Pipeline Stage** is many-to-one and is the field that changes most often on a Deal; every change is expected to also produce an Activity and an Audit Log entry.
- **Activities** are polymorphic in the sense that they can attach to a Contact _or_ a Deal (or both, when a Deal-level event should also surface on the associated Contact's timeline) — this is what powers a single unified timeline view.
- **AI Chat → AI Messages** is one-to-many and ordered (conversation turn order matters); **AI Message → Tool Executions** is one-to-many because a single model turn can invoke multiple tools before producing a final response.
- **Document → Document Chunks → Embedding** is a strict one-to-many-to-one chain, kept separate from AI Chats entirely — a Document is retrieval infrastructure, not conversational data (see [RAG Data](#8-rag-data)).
- **Audit Logs** don't belong to any single entity above them — they reference _whatever_ entity the action touched (a Deal, a Contact, a Settings change) generically, so the log can grow to cover new entity types without a schema change.

---

## 4. Multi-tenancy

Every tenant-scoped table carries a reference back to its Organization — either directly, or transitively through a required parent (an AI Message doesn't need its own Organization reference if its parent AI Chat already has one, but the _query layer_ always resolves back to an Organization before touching data).

**Why this is critical, not just tidy:** a CRM's entire value is the trust that Company A's pipeline, contacts, and AI conversation history are never visible to Company B. A single missed tenant filter is not a minor bug — it's a data breach. Because AgentCRM is a starter kit that will be forked and modified by developers of varying experience levels, tenant isolation cannot depend on every future contributor remembering to add a `WHERE organizationId = ...` clause by hand in every query.

**MVP approach — enforced at the application layer.** Tenant scoping is enforced centrally: the authenticated request context (derived from the JWT, see [Security](#10-security)) carries the caller's Organization, and the data-access layer is structured so that fetching _any_ tenant-scoped entity requires that context to be present — there is no "unscoped" query path available to feature code. This keeps the mental model simple and matches the project's teaching goal (see [01_PRD.md](01_PRD.md)) of demonstrating clean application-layer patterns before reaching for database-level enforcement.

**Future enhancement — Row-Level Security (RLS).** As the system matures (and especially once it's offered as managed hosting, see Monetization in the PRD), Postgres Row-Level Security is the natural next layer of defense: policies enforced _by the database itself_, independent of application code correctness. This is explicitly a defense-in-depth addition, not a replacement for application-layer scoping — the two are complementary, and RLS is the safety net for the case where application logic has a bug.

---

## 5. Soft Deletes

CRM data is never truly disposable, even when a user clicks "delete." A deleted Contact might turn out to be needed for a compliance audit, might have been deleted by mistake, or might be the primary contact on a Deal that's still referenced from Activities and Notes a team relies on. Permanently destroying rows on every delete action would make one careless click unrecoverable and would silently orphan every record that referenced it.

**Strategy:** tenant-scoped entities carry a nullable "deleted at" timestamp rather than being physically removed on delete. A `null` value means the record is active; a timestamp means it's been deleted (by whom is captured via the corresponding Audit Log entry, not on the record itself). All standard read paths filter to non-deleted records by default, so a soft-deleted row behaves as "gone" everywhere in the product without actually being gone.

**What this buys us:**

- **Recoverability** — an accidental delete is a restore action, not a support escalation and a backup restore.
- **Referential safety** — a Deal whose Contact was deleted still has a Contact to resolve (marked deleted), rather than a dangling reference or a cascade that silently deletes the Deal too.
- **Auditability** — combined with Audit Logs, the system can always answer "what did this record look like, and who removed it."

**Where hard deletes still apply:** soft delete is the default, not a dogma. Genuine permanent erasure is reserved for explicit, deliberate workflows — most importantly GDPR-style right-to-erasure requests (see [FR requirements in the PRD](01_PRD.md)) — which are a distinct, logged operation from a user clicking "delete" in the UI, and typically operate after a retention window has passed on the soft-deleted record.

---

## 6. Audit Logs

If an AI agent can take actions in the CRM (draft an email, move a deal, create a task) with the same authority as a human user, the audit trail is what makes that trustworthy. Every security-relevant or business-relevant action — regardless of whether a human or the AI agent performed it — writes an Audit Log entry.

An Audit Log entry captures: **who** (or what — a User, or "AI agent acting on behalf of User X"), **what action**, **on which entity**, **when**, and enough context to reconstruct intent (e.g., the previous and new value for a changed field, where relevant).

Representative events that must be audited:

- Authentication: login, logout, failed login attempts, password/credential changes
- Access control: role changed, permission granted/revoked, member invited/removed
- Pipeline activity: deal created, deal moved between stages, deal closed/lost
- Task lifecycle: task created, task completed, task reassigned
- AI actions: AI generated an email draft, AI chat message sent, a tool was executed on the AI agent's behalf, an AI-suggested action was accepted or rejected by a human
- Data operations: record deleted (soft), record restored, bulk import run, data export requested
- Platform: API key created/revoked, webhook created/failed, settings changed

Audit Logs are **append-only** — the data-access layer never exposes an update or delete path for them, by design. If audit data itself needs correction, that's a new entry ("correction of entry X"), not a mutation of history.

---

## 7. AI Data

AgentCRM orchestrates AI behavior with LangGraph, but LangGraph's own execution state (its checkpointing of an in-flight graph run) is runtime/operational state — it's built to resume a run, not to be the system's permanent, queryable business record. AgentCRM's own AI tables are that permanent record: what LangGraph produces gets written here, and this is what the CRM UI, Developer Mode Logs, and future reporting actually query against. This separation means the orchestration engine can be upgraded or even swapped without losing conversation history.

The AI data model exists to answer four kinds of questions:

1. **Conversational** — what was said, in what order, in which chat? (**AI Chats** → **AI Messages**, ordered)
2. **Behavioral** — what did the agent _do_, not just say? (**Tool Executions**, linked to the message that triggered them — this is the data behind the Developer Mode Function Calling Explorer)
3. **Reproducibility** — what exact instructions produced this behavior? (**Prompt Templates**, versioned, referenced by the Messages that were generated using them)
4. **Operational/cost** — what did this cost, in money and time? Each AI Message carries its own **model name**, **token usage** (input/output), **latency**, and **estimated cost**, recorded at write time rather than computed later — this is what powers the Developer Mode AI Playground and Logs, and is the foundation for any future usage-based billing.

Keeping token/latency/cost as attributes directly on the Message (rather than normalized into a separate "usage" table) is a deliberate denormalization: this data is written once, never updated, and almost always read alongside the message itself — normalizing it would only add join cost for no integrity benefit.

---

## 8. RAG Data

Documents, Chunks, and Embeddings are modeled as their own entity family, entirely separate from AI Chats and Files, for reasons that matter architecturally, not just cosmetically:

- **Different lifecycle.** A chat message is written once and never changes. A Document may be re-processed — re-chunked, re-embedded with a new model — multiple times over its life without its business identity changing.
- **Many-to-many usage.** A single Document (e.g., an org's product knowledge base article) can be retrieved into _many_ different chats over time. Storing it inside a chat's structure would mean duplicating it per conversation instead of referencing it.
- **Independent access control.** Who can _upload or manage_ a knowledge Document is a different permission from who can _participate in_ a chat that happens to retrieve from it. Coupling the two models would couple those permissions unnecessarily.
- **Model portability.** Embeddings are tied to the embedding model that generated them. Keeping Embeddings as their own entity (rather than a column on Chunks) means migrating to a new embedding model is "generate a new set of Embeddings for existing Chunks," not "redesign the Chunk table."
- **Storage and query shape are different.** Chat data is queried by conversation and time order. RAG data is queried by similarity search over vectors, filtered by metadata (source, version) — a fundamentally different access pattern that deserves its own indexing strategy (`pgvector` indexes) independent of chat tables.

Each Document additionally carries **metadata** (arbitrary structured attributes — subject, owner, tags), **source** (where it came from — manual upload, synced integration, CRM export), and **version** (so re-ingesting an updated source document doesn't destroy the retrieval history tied to the prior version, and stale Chunks/Embeddings can be deprecated deliberately rather than silently).

This entire layer is future scope (post-`pgvector` adoption per the PRD), but is designed into the schema now so its eventual arrival is additive, not a retrofit.

---

## 9. Performance

- **Indexes** follow access patterns, not guesswork: every foreign key is indexed by default (Prisma does this), and composite indexes are added where queries consistently filter on more than one column together — most importantly `(organizationId, createdAt)`-shaped indexes on high-volume tables (Activities, Audit Logs, AI Messages), since "recent activity for this org" is the dominant read pattern on all three.
- **Pagination** on large, ever-growing tables (Activities, Audit Logs, AI Messages) uses cursor/keyset pagination rather than offset-based pagination — offset pagination degrades linearly with table size and produces inconsistent pages under concurrent writes, both of which are unacceptable for an audit trail or a live chat history.
- **Search** starts with Postgres native full-text search (`tsvector`/`tsquery`) over Contacts, Companies, and Deals for MVP — sufficient at starter-kit scale and requires no additional infrastructure. This is a deliberate "boring technology at the core" choice (see [Product Principles, 01_PRD.md](01_PRD.md)); a dedicated search or vector engine is a future swap-in behind the same query interface, not an MVP requirement.
- **Filtering & sorting** on list views (pipeline board, contact list) are supported by indexing the columns those views actually filter/sort on by default — Pipeline Stage, owner, due date, created date — rather than adding indexes reactively after a slow query is reported.
- **Caching** is applied at the layer where recomputation is expensive relative to staleness tolerance: dashboard aggregates (pipeline value, stage counts) and AI responses to identical prompts are the primary caching candidates (Redis-backed), not raw entity reads, which stay simple and cache-free in MVP to avoid premature complexity.
- **Partitioning** (future) is the eventual answer for the tables that grow unbounded and fastest — Audit Logs and AI Messages are the obvious first candidates, partitioned by time (e.g., monthly) once volume makes it worthwhile. Not needed at starter-kit scale, but the append-only, timestamp-ordered design of both tables makes this a clean addition later rather than a redesign.

---

## 10. Security

- **JWT ownership.** A JWT issued at login identifies exactly one User and, where relevant to the request, the Organization the caller is currently acting within (via their Organization Member relationship). The token is the sole source of "who is asking" — request payloads are never trusted to self-declare their own user or organization identity.
- **Organization isolation.** As detailed in [Multi-tenancy](#4-multi-tenancy), the Organization a request operates under is resolved from the authenticated session, never from client-supplied input, closing off the most common tenant-isolation bug class (a client passing a different `organizationId` than the one it's authorized for).
- **Role-Based Access Control.** Every authenticated action checks the caller's Role (via their Organization Member) against the Permissions required for that action. Permissions are explicit and named rather than inferred from role name string-matching, so "can this Role do X" is always a direct lookup, not implicit logic scattered through route handlers.
- **API Keys** are treated like passwords: only a hash is stored, the full secret is shown to the user exactly once at creation, and keys are scoped to an Organization and (in the full Developer Mode build) a specific subset of Permissions — so a leaked key used for read-only integrations can't be used to delete data.
- **Secrets** (BYO LLM provider keys, integration credentials) are never stored in plaintext. Where they must live in the database (e.g., a per-organization OpenAI key for the AI Model Configuration in Developer Mode), they're encrypted at the application layer before storage — the database itself is not the trust boundary for secret material.
- **Encryption** applies both in transit (TLS everywhere, no exceptions for internal traffic) and at rest (disk-level encryption on the database as a baseline, with column-level encryption reserved for the specific secret fields called out above rather than applied blanket, which would make the data unqueryable for no added benefit).

---

## 11. Future Expansion

AgentCRM's core entities (Contact, Company, Deal, Pipeline/Stage) are deliberately domain-agnostic containers rather than sales-specific ones — the vocabulary is generic on purpose so that forking into a new vertical is a _configuration_ exercise, not a _schema redesign_:

| Vertical fork       | Contact represents                                                     | Deal represents                   | Pipeline represents                                     |
| ------------------- | ---------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------- |
| **Recruitment CRM** | A candidate                                                            | A placement/job application       | Hiring stages (sourced → interviewing → offer → placed) |
| **Agency CRM**      | A client stakeholder                                                   | A project or retainer engagement  | Project delivery or sales stages                        |
| **Real Estate CRM** | A buyer or seller                                                      | A property transaction            | Listing-to-close stages                                 |
| **Medical CRM**     | A patient _(requires additional compliance controls — see note below)_ | A course of treatment or referral | Care pathway stages                                     |
| **School CRM**      | A student or guardian                                                  | An enrollment                     | Admissions pipeline stages                              |

This works today because vertical-specific detail lives in the schema's built-in extension points, not in new tables: **Tags** for ad hoc segmentation, **Settings** for org-level configuration (renaming concepts in the UI, choosing which Pipeline is default), and Company/Contact fields general enough to be relabeled rather than restructured per vertical.

The natural next step — explicitly out of MVP scope, see [01_PRD.md](01_PRD.md) Future Scope — is a **Custom Objects** capability: letting an Organization define wholly new entity types (e.g., "Property Listing" for a real estate fork, "Course" for a school fork) through configuration rather than a code change or migration. The current schema is designed to make that additive: Custom Objects would follow the same Organization-scoped, soft-deletable, audited pattern every other entity already follows, plumbing into the existing Activity/Note/Task/Tag/AI layers rather than requiring new ones.

**Compliance note:** verticals handling regulated data (health records under HIPAA, student records under FERPA) will need additional controls beyond what the generic core provides — stricter encryption, access logging, and data residency guarantees. The schema doesn't preclude this, but a fork targeting those verticals should treat compliance hardening as required additional work, not something inherited for free.

---

## 12. Design Principles

1. **Everything belongs to an Organization.** If a table doesn't have a clear answer to "which Organization does this row belong to" (directly or via its parent), that's a design smell to resolve before the table ships.
2. **Never duplicate data unnecessarily.** Reference, don't copy — a Deal references its Contact rather than duplicating contact fields onto itself. Denormalization is used deliberately in specific, justified cases (AI Message cost/usage — see [AI Data](#7-ai-data)), never by default.
3. **Prefer composition over duplication.** New verticals and new features should be built by composing existing entities (Tags, Settings, metadata) rather than cloning a table with minor variations.
4. **AI should consume structured data, not scrape it.** Anything an AI agent needs to reason over or act on should be a well-named entity/relationship, not text the model has to parse to recover structure that already existed.
5. **Keep entities modular.** Each entity has one clear responsibility (Notes are human commentary, Activities are system timeline events, AI Messages are conversational data) — resist merging distinct concepts into one table for convenience.
6. **Every table has `createdAt` and `updatedAt`.** Non-negotiable baseline for debuggability, sorting, and auditability, independent of whatever else a table tracks.
7. **Prefer UUID primary keys.** Avoids leaking sequential-ID business intelligence (row counts, growth rate) across tenant boundaries, and avoids collisions when data is exported/imported between environments (e.g., a fork's demo seed data).
8. **Support soft deletes by default** on tenant-scoped, user-facing data; reserve hard deletes for deliberate, logged compliance workflows (see [Soft Deletes](#5-soft-deletes)).
9. **Audit everything that matters, for humans and AI alike.** If an action would need explaining to a customer during a support escalation or a security review, it should already be in the Audit Log before that conversation happens.
10. **Design for the fork, not just the fork's first feature.** Every new entity should be evaluated against "does this stay generic enough for a recruitment/agency/real-estate fork to reuse, or did we just build a sales-CRM-specific table" — see [Future Expansion](#11-future-expansion).
