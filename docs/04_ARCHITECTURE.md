# AgentCRM — Software Architecture

**Document Owner:** Engineering
**Status:** Draft v1.0
**Last Updated:** 2026-07-24
**Stack:** Next.js · TypeScript · Tailwind CSS · shadcn/ui · Express.js · PostgreSQL · Prisma · JWT · OpenAI/Claude · LangGraph · (future: Redis, Docker, pgvector)

> **Scope note:** This document describes system architecture — layers, responsibilities, and the boundaries between them — not implementation. It contains no code and no folder structures; those are expected to evolve and are documented closer to the code itself. See [01_PRD.md](01_PRD.md) for product context and [02_DATABASE.md](02_DATABASE.md) for data model rationale. Deeper treatment of specific subsystems lives in their own documents — [07_TOOLS.md](07_TOOLS.md), [08_RAG.md](08_RAG.md), [09_SECURITY.md](09_SECURITY.md), [10_DEPLOYMENT.md](10_DEPLOYMENT.md) — this document is the map that ties them together.

---

## 1. Architectural Philosophy

AgentCRM's architecture optimizes for one outcome above all: a developer forking this codebase should be able to understand where a given piece of logic lives, change it confidently, and extend it without those changes rippling unpredictably through the rest of the system. That's not a generic engineering nicety here — it's the product's core value proposition (see [01_PRD.md](01_PRD.md)). The following principles all serve it.

**Modular architecture.** The system is built as a set of well-bounded modules — feature domains on the backend, feature folders on the frontend — each owning its own logic end-to-end rather than being scattered across generic layers. A module is a unit you can read, test, and reason about in isolation.

**Separation of concerns.** Each part of the system has exactly one job. Routes route. Controllers translate HTTP to business calls. Services hold business rules. Repositories talk to the database. AI orchestration lives behind its own boundary entirely. No layer reaches past its neighbor to do another layer's job — a controller never queries the database directly, and a service never knows Prisma exists.

**Clean Architecture, applied pragmatically.** Dependencies point inward: infrastructure (database, AI providers, external APIs) depends on business logic's interfaces, not the other way around. This is what makes it possible to swap a Prisma repository for a test double, or an OpenAI provider for a local model, without touching the business logic that uses them. AgentCRM doesn't chase Clean Architecture dogma for its own sake — it adopts the parts (dependency direction, layer isolation) that directly pay for themselves in testability and swappability, and skips ceremony that wouldn't.

**Feature-based organization.** Code is organized primarily by _what it does for the business_ (Contacts, Deals, AI Chat) rather than by _what kind of file it is_ (all controllers together, all services together). See [Feature Modules](#5-feature-modules) for the full rationale — this is one of the architecture's most load-bearing decisions for a starter kit meant to be forked and trimmed.

**Scalability by default, not by redesign.** The backend is stateless by construction (no server-side session state — see [Security Architecture](#9-security-architecture)), which means horizontal scaling is an infrastructure decision, not an architecture change. The same principle extends to the AI layer and the data model (see [02_DATABASE.md](02_DATABASE.md)) — nothing here assumes a single running instance.

**Testability as a structural property, not an afterthought.** Because each layer depends on interfaces rather than concrete implementations (dependency injection — see [Engineering Principles](#13-engineering-principles)), business logic can be tested against fakes for the database and the AI layer without spinning up either. Testability here is a consequence of the layering, not a separate effort layered on top of it.

---

## 2. High-Level System Architecture

At the highest level, a request flows through a fixed set of layers, each with a single, non-overlapping responsibility:

```
Browser
   │  HTTPS
   ▼
Frontend  (Next.js — Server Components + Client Components)
   │  REST (JSON over HTTPS)
   ▼
Express API  (Routes → Middleware → Controllers)
   │
   ▼
Business Layer  (Services — orchestration, business rules)
   │
   ├─────────────────────────┐
   ▼                         ▼
Database Layer            AI Layer
(Repositories → Prisma     (AI Service → Model Router →
 → PostgreSQL)               Provider → Tools)
   │                         │
   └───────────┬─────────────┘
               ▼
      Response assembled in Service
               ▼
        Controller → JSON
               ▼
        Frontend renders
               ▼
           Browser
```

**Layer responsibilities:**

- **Browser** — renders the UI and holds no business logic of its own; every meaningful decision is made server-side.
- **Frontend (Next.js)** — responsible for presentation, routing, and user interaction; calls the backend as a client of the REST API rather than reimplementing business rules. See [Frontend Architecture](#3-frontend-architecture).
- **Express API (Routes → Middleware → Controllers)** — the system's single entry point for all business operations. Responsible for authentication, request validation, and translating HTTP in and out of the business layer — nothing more. See [Backend Architecture](#4-backend-architecture).
- **Business Layer (Services)** — where AgentCRM's actual behavior lives: what happens when a deal moves stage, what happens when a user asks the AI a question. Services orchestrate repositories and the AI layer but don't know how either is implemented underneath.
- **Database Layer (Repositories → Prisma → PostgreSQL)** — the only path to persisted data. See [02_DATABASE.md](02_DATABASE.md) for what's stored and why.
- **AI Layer (AI Service → Model Router → Provider → Tools)** — the only path to any LLM. Invoked by the Business Layer exactly like any other dependency, never bypassed. See [AI Architecture](#6-ai-architecture).
- **Response** — assembled back in the Service that initiated the request, returned through the Controller as a shaped API response, never as raw database or provider output.

Not every request touches the AI Layer — most CRUD operations (creating a Contact, updating a Deal) flow Business Layer → Database Layer only. The AI Layer is a peer dependency of the Database Layer from the Business Layer's point of view, not a step every request passes through.

---

## 3. Frontend Architecture

The frontend is a Next.js application using the App Router, organized to mirror the backend's feature boundaries rather than diverging into its own structure — a developer who understands the Deals feature on the backend should find its frontend counterpart immediately recognizable.

- **App Router** — used for its route-based code organization and its ability to keep data-fetching close to the routes that need it (server components), reducing the amount of client-side fetching/loading-state boilerplate the app has to hand-manage. Route groups separate concerns like authenticated dashboard routes from public/marketing routes.
- **Feature folders** — UI, hooks, and frontend-local logic for a given domain (Contacts, Deals, AI Chat) are grouped together rather than split across app-wide `components/`, `hooks/`, `utils/` buckets. A feature folder is the frontend's equivalent of a backend feature module (see [Feature Modules](#5-feature-modules)) — same rationale, same benefit.
- **Components** — split between generic, reusable primitives (buttons, inputs, dialogs — largely sourced from shadcn/ui) and domain components that compose those primitives into feature-specific UI (a Deal card, a Contact timeline entry). Domain components live in their feature folder; primitives live in a shared, feature-agnostic layer.
- **Hooks** — encapsulate data-fetching, mutation, and feature-local state so components stay declarative and focused on rendering. A hook is where "how do we load this Contact and keep it fresh" lives, not the component.
- **Services (frontend API client layer)** — a thin, typed layer wrapping calls to the REST API. This is the single place that knows the API's request/response shapes, so an API contract change is a one-place update, not a hunt through every component that happens to fetch data.
- **State management** — deliberately minimal. Server state (anything that lives in the database) is owned by the data-fetching layer and its cache, not duplicated into a global store. Local UI state (a modal being open, a form's in-progress values) stays local to the component/hook that needs it. A small amount of genuinely cross-cutting state (the authenticated user, the active Organization) is the only state promoted to an app-wide context — the architecture treats a growing global store as a smell, not a default.
- **Forms** — validated against the same schema contracts the backend validates against (see [Validation](#4-backend-architecture)), so "what makes a Contact valid" is defined once and enforced consistently on both sides rather than drifting.
- **Tables** — list views (contact lists, deal lists, audit logs) share a common data-table pattern supporting pagination, sorting, and filtering, so the pagination strategy decided in [02_DATABASE.md](02_DATABASE.md) (cursor-based for high-volume tables) has one consistent frontend consumer, not a bespoke implementation per screen.
- **Dashboard** — composed from independent, self-contained widgets (pipeline value, stage breakdown, recent activity) rather than one monolithic dashboard component — each widget owns its own data-fetching, so adding or removing a widget doesn't touch the others.

---

## 4. Backend Architecture

The backend follows a strict layered structure inside each feature module. Every request passes through these layers in the same order, and each layer has a responsibility the others are not permitted to take on:

| Layer              | Responsibility                                                                                                                                                                         | Explicitly NOT responsible for                                                                                                                                                                         |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Routes**         | Map an HTTP method + path to a controller action. Pure wiring.                                                                                                                         | Any logic, validation, or business rules.                                                                                                                                                              |
| **Middleware**     | Cross-cutting concerns applied before a request reaches a controller: JWT verification, Organization context resolution, rate limiting, request logging.                               | Feature-specific business logic.                                                                                                                                                                       |
| **Validation**     | Verify the shape and constraints of incoming input against a schema before it reaches business logic.                                                                                  | Deciding _what to do_ with valid input.                                                                                                                                                                |
| **Controllers**    | Translate an HTTP request into a business-layer call, and a business-layer result into an HTTP response (status code, JSON shape).                                                     | Business rules, database access, AI calls.                                                                                                                                                             |
| **Services**       | The business layer. Own business rules and orchestration — e.g., "moving a deal to Closed Won also creates an Activity and may trigger a Notification."                                | Knowing how data is persisted (that's the Repository's job) or how an AI provider works (that's the AI Service's job).                                                                                 |
| **Repositories**   | The only layer permitted to talk to Prisma/PostgreSQL. Encapsulate query logic and enforce Organization scoping (see [Multi-tenancy, 02_DATABASE.md](02_DATABASE.md#4-multi-tenancy)). | Business rules — a repository fetches and persists data; it doesn't decide what should happen as a result.                                                                                             |
| **Utilities**      | Small, pure, stateless helper functions (formatting, id generation) with no business meaning of their own.                                                                             | Anything stateful or business-specific.                                                                                                                                                                |
| **Configuration**  | Load and validate environment/config once at startup; the single source of truth every other layer reads from.                                                                         | Being read from ad hoc across the codebase — layers receive config, they don't fetch it themselves.                                                                                                    |
| **Error Handling** | A centralized mechanism (see [Error Handling Strategy](#10-error-handling-strategy)) that every layer raises typed errors into, rather than formatting its own HTTP error responses.   | Silent failure or inconsistent error shapes per feature.                                                                                                                                               |
| **Logging**        | Structured, correlation-ID-based technical logging of what the system did, for debugging and observability.                                                                            | Business-event history — that's the Audit Log's job (see [02_DATABASE.md](02_DATABASE.md#6-audit-logs)); logs and audit trails are deliberately separate systems with different retention and purpose. |

The value of this strictness is that any bug or change request has an obvious address: "the response shape is wrong" is a Controller problem, "the wrong Contacts are returned" is a Repository problem, "the wrong thing happens when a deal closes" is a Service problem. Layers are never skipped as a shortcut, even when it would be faster in the moment — a Controller calling Prisma directly "just this once" is exactly the kind of shortcut that makes a starter kit unforkable.

---

## 5. Feature Modules

AgentCRM is organized around feature modules rather than a technical-layer-first structure. Each module owns its full stack — routes through repositories on the backend, and the corresponding feature folder on the frontend — for a single business domain:

| Module            | Owns                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------ |
| **Auth**          | Login, session/token issuance, password/credential management.                                   |
| **Organizations** | Organization lifecycle, membership, invitations.                                                 |
| **Contacts**      | Contact CRUD, search, tagging.                                                                   |
| **Companies**     | Company CRUD and their relationship to Contacts.                                                 |
| **Deals**         | Deal CRUD, stage transitions, pipeline value logic.                                              |
| **Pipelines**     | Pipeline and Stage configuration.                                                                |
| **Tasks**         | Task CRUD, due dates, assignment, completion.                                                    |
| **Activities**    | Timeline event recording and retrieval.                                                          |
| **Files**         | Upload, storage pointer management, retrieval.                                                   |
| **AI**            | The AI Service, Model Router, Provider adapters — see [AI Architecture](#6-ai-architecture).     |
| **RAG**           | Document ingestion, chunking, retrieval — see [RAG Architecture](#8-rag-architecture).           |
| **Tool Calling**  | Tool Registry and Tool Executor — see [Tool Calling Architecture](#7-tool-calling-architecture). |
| **Notifications** | In-app (and future email/push) alert delivery.                                                   |
| **Settings**      | Organization-level configuration, including Developer Mode.                                      |

**Why feature-based, not layer-based, at the top level.** A layer-first structure (all routes together, all services together) optimizes for "I know what _kind_ of file I'm looking for," but AgentCRM's actual unit of change is a _feature_, not a _layer_ — adding a field to Deals touches a route, a controller, a service, and a repository, all for Deals, and none of that work should require navigating unrelated Contacts or Tasks code to get there. Feature modules make the unit of understanding, the unit of testing, and the unit of forking the same thing: a developer removing the "Files" module for a fork that doesn't need attachments should be able to delete one module's worth of code, not go hunting across five layer-first folders for every Files-related fragment. This directly serves the [Product Principle](01_PRD.md#18-product-principles) of being forkable by default and the [Database Design Principle](02_DATABASE.md#12-design-principles) of designing for the fork, not just the fork's first feature.

Each module internally still follows the layered structure from [Backend Architecture](#4-backend-architecture) — feature-based and layered aren't competing choices, they're orthogonal: layers describe responsibility _within_ a module, modules describe boundaries _between_ domains.

---

## 6. AI Architecture

**No business module calls an LLM provider SDK directly — not OpenAI's, not Anthropic's, not anyone's.** Every AI-driven feature — summarization, chat, drafting, lead scoring — is invoked by a Service calling the AI Layer through one abstraction:

```
Business Logic (a Service)
        │
        ▼
    AI Service
        │
        ▼
   Model Router
        │
        ▼
     Provider   (OpenAI / Claude / Gemini / local model)
        │
        ▼
      Tools     (function-calling / tool execution — see Tool Calling Architecture)
        │
        ▼
    Response
```

- **AI Service** is the only interface a Service is allowed to call. It exposes intent-level operations (_summarize this thread_, _draft a follow-up_, _answer this question about the CRM_) — never a raw "send this prompt to a model" primitive that would let call sites leak provider-specific concerns.
- **Model Router** decides which provider and model actually handles a given AI Service call, based on configuration (per-feature, per-Organization — set via Developer Mode's AI Model Configuration). The Business Layer never chooses a model; it asks for an outcome, and the Router decides how that outcome gets produced.
- **Provider** is an adapter boundary: each supported vendor (OpenAI, Claude, Gemini, and eventually local/self-hosted models) implements the same internal contract. Orchestration frameworks like LangGraph are invoked _inside_ this boundary, not wired directly into the Business Layer — so the choice of orchestration library is as swappable as the choice of model vendor.
- **Tools** is the function-calling layer the Provider can invoke mid-response — see [Tool Calling Architecture](#7-tool-calling-architecture) for how a tool call is registered, authorized, and executed.
- **Response** returns to the AI Service in one normalized shape regardless of which provider produced it — the Business Layer never has to special-case "if this was Claude, parse the tool call differently."

**Why the abstraction is non-negotiable, not a nice-to-have:**

- **Provider portability** — adding Gemini support, or a local model for a privacy-sensitive fork, means writing one new Provider adapter, not touching every AI feature.
- **Centralized logging, cost tracking, and prompt management** — because every AI call passes through one choke point, Developer Mode's Logs, AI Playground, and Prompt Management (see [01_PRD.md](01_PRD.md#8-developer-mode)) are possible without per-feature instrumentation.
- **Testability** — Business Layer logic can be tested against a fake AI Service, with no network call and no dependency on a real model's non-determinism.
- **Consistent guardrails** — rate limiting, PII handling, and graceful degradation when a provider is unreachable (see [Error Handling Strategy](#10-error-handling-strategy)) are implemented once, in the AI Service, instead of once per feature.

This is treated as an architectural invariant enforced in code review: a pull request that imports a provider SDK outside the AI Layer is a defect, not a style preference.

---

## 7. Tool Calling Architecture

Tool calling is what lets the AI agent _act_ on the CRM (create a task, update a deal stage) rather than only talk about it. This is deliberately architected as its own subsystem, not an implicit side effect of a prompt, because giving a model the ability to mutate data demands the same rigor as any other write path in the system.

- **Tool Registry** — the central, declarative catalog of every tool the AI is allowed to call. Each registered tool declares its name, description, expected input shape, and the permission required to execute it. The Registry is the single source of truth consumed both by the Provider (as the set of functions it may call) and by Developer Mode's Tool Registry UI (as what a developer can see, enable, or disable) — there is exactly one list, never a UI-side copy that can drift from what the model actually has access to.
- **Tool Executor** — the component that runs a tool once the model requests it. It resolves the requested tool from the Registry, confirms the calling context is authorized to use it, validates the supplied arguments, executes the underlying business operation (by calling the same Service layer a human-triggered request would call — a tool never has a private, unaudited path to the database), and captures the outcome.
- **Permissions** — a tool execution carries the same Organization and Role context as any other action in the system (see [Security Architecture](#9-security-architecture)). The AI agent has no standing authority of its own; it can only do what the user it's acting on behalf of could do directly. This is what keeps "let the AI take actions" from being a privilege-escalation path.
- **Validation** — arguments produced by the model are untrusted input, exactly like a request body from a browser. They're validated against the tool's declared schema before execution, using the same validation discipline as [Backend Architecture's](#4-backend-architecture) Validation layer.
- **Execution logging** — every tool call is recorded as a Tool Execution (see [02_DATABASE.md](02_DATABASE.md#7-ai-data)), capturing the tool, arguments, result, and outcome. This is both an operational necessity (the Developer Mode Function Calling Explorer is a direct view over this data) and a trust necessity (the Audit Log entry for "AI moved this deal" traces back to the exact tool call that did it).
- **Result formatting** — a tool's result is normalized to a consistent shape before being handed back to the model, so the model's downstream reasoning isn't disrupted by inconsistent output formats across different tools, and so tool output can be rendered predictably in the UI when surfaced to the user.

---

## 8. RAG Architecture

Retrieval-augmented generation lets an AI response draw on an Organization's own documents rather than only its training data. The pipeline is a straight-line flow, with each stage owned by a distinct part of the system:

```
Document Upload
        │
        ▼
    Chunking
        │
        ▼
   Embeddings
        │
        ▼
  Vector Store   (pgvector)
        │
        ▼
   Retrieval
        │
        ▼
       LLM        (via the AI Service — see AI Architecture)
        │
        ▼
     Answer
```

- **Document Upload** — the ingestion entry point. Captures the source document along with its metadata, source, and version (see [02_DATABASE.md](02_DATABASE.md#8-rag-data)) — ingestion is a first-class, tracked operation, not a fire-and-forget file drop.
- **Chunking** — splits a Document into retrieval-sized segments, preserving order and the offset back to the source. Chunking strategy is a configuration concern, not a fixed constant, since the right chunk size depends on document type and the model consuming it.
- **Embeddings** — each chunk is converted to a vector representation by an embedding model. This call is itself routed through the same [AI Architecture](#6-ai-architecture) Provider abstraction as any other model call — embeddings are provider-dependent, and RAG doesn't get an exemption from the "no direct provider calls" rule.
- **Vector Store (pgvector)** — similarity search infrastructure, deliberately built on the same PostgreSQL instance already in use rather than introducing a dedicated vector database. For a starter kit, one fewer piece of infrastructure to run and understand outweighs the marginal performance ceiling a specialized vector store would offer at AgentCRM's target scale.
- **Retrieval** — given a query, returns the top-k most relevant chunks, optionally filtered by document metadata (source, recency). Retrieval is a read path with its own performance characteristics, distinct from the transactional CRM queries described in [02_DATABASE.md](02_DATABASE.md#9-performance).
- **LLM** — retrieved chunks are injected as context into the same AI Service call path used by every other AI feature. RAG is not a parallel AI pipeline living outside the architecture in [AI Architecture](#6-ai-architecture) — it's the AI Service being handed retrieved context before it calls the Provider.
- **Answer** — returned to the Business Layer exactly like any other AI Service response, including the ability to trigger a Tool Call if answering the question requires taking an action rather than only returning information.

---

## 9. Security Architecture

Security is treated as cross-cutting infrastructure, not a feature module — every layer described in this document participates in it. Full detail lives in [09_SECURITY.md](09_SECURITY.md); this section is the architectural summary.

- **JWT** — stateless authentication. A verified token is the sole source of caller identity for every request; no server-side session store is consulted, which is also what keeps the backend horizontally scalable (see [Scalability](#12-scalability)).
- **RBAC** — Role and Permission checks are enforced in the Service layer, against the caller's Role within the Organization the request is scoped to (see [02_DATABASE.md](02_DATABASE.md#1-identity--access)). Controllers never make authorization decisions themselves.
- **Organization isolation** — enforced in the Repository layer (see [Multi-tenancy, 02_DATABASE.md](02_DATABASE.md#4-multi-tenancy)); the Organization a request operates under comes from the authenticated context, never from client-supplied input.
- **Validation** — every request boundary (HTTP input, and tool-call arguments — see [Tool Calling Architecture](#7-tool-calling-architecture)) is schema-validated before it reaches business logic.
- **Rate limiting** — applied at the Middleware layer, both per-IP and per-API-key, protecting against abuse of standard endpoints and, critically, against runaway AI provider cost from a misbehaving client.
- **Input sanitization** — applied both for data destined for rendering in the UI (XSS) and data destined for an LLM prompt (prompt-injection surface), since AgentCRM treats "text a user typed that an AI will read" as its own class of untrusted input.
- **Secrets** — never committed, loaded via environment configuration, and encrypted at the application layer when they must be persisted (e.g., a per-Organization provider API key set via Developer Mode).
- **API Keys** — hashed at rest, scoped to an Organization and optionally a Permission subset, and revocable — treated with the same rigor as user credentials (see [02_DATABASE.md](02_DATABASE.md#10-security)).

---

## 10. Error Handling Strategy

- **Centralized error handling.** A single error-handling boundary at the edge of the Express application is the only place HTTP error responses are formatted. Services and repositories raise typed, descriptive errors; they never construct an HTTP response themselves — that would leak HTTP concerns into layers that shouldn't know HTTP exists.
- **Logging.** Every unhandled error is logged with a correlation ID that ties it back to the originating request, so a failure can be traced across layers (and, for AI-involved requests, back to the specific AI Service call — see [AI Data, 02_DATABASE.md](02_DATABASE.md#7-ai-data)) without guesswork.
- **Monitoring.** Error rates are tracked as a signal in their own right, with AI-specific failures (provider timeouts, tool execution failures) monitored distinctly from core CRM errors — a spike in AI failures and a spike in database errors point to different problems and should page differently.
- **Retry policies.** Transient failures — a provider timeout, a momentary database connection issue — are retried with backoff at the layer closest to the failure (inside the Provider adapter, inside the Repository), not by re-throwing and hoping the caller handles it. Retries are bounded and never silently infinite.
- **Graceful degradation.** This is the strategy's central rule: **AI failures must never break the CRM.** Core CRUD paths have no runtime dependency on the AI Layer being reachable — a Contact can be created, a Deal can be moved, a Task can be completed with the AI provider fully down. When an AI feature fails, it fails _locally and visibly_ ("AI is temporarily unavailable — try again") without cascading into the page, the record, or an unrelated feature. This mirrors [FR-11 in 01_PRD.md](01_PRD.md#12-functional-requirements) and is treated as a release-blocking requirement, not a best-effort goal.

---

## 11. Deployment Architecture

Full operational detail lives in [10_DEPLOYMENT.md](10_DEPLOYMENT.md); this section describes the shape of the deployment, not the procedure.

- **Frontend** — the Next.js application, deployable either to a platform built for it (e.g., Vercel) or as a standalone container — the architecture doesn't lock a fork into one hosting choice.
- **Backend** — the Express API, packaged as a container image so "how do I run the backend" has exactly one answer across local development, self-hosting, and production.
- **Database** — PostgreSQL, run via Docker Compose for local/self-hosted use and swapped for managed Postgres (any provider) in production — the application has no code-level dependency on a specific Postgres hosting choice.
- **Object storage** — Files (see [02_DATABASE.md](02_DATABASE.md#2-core-entities)) are stored in S3-compatible object storage, not on the application server's disk, so backend instances remain stateless and interchangeable.
- **Redis (future)** — the planned backing store for caching, rate-limit counters, and the background job queue once those move from in-process to shared infrastructure (see [Scalability](#12-scalability)).
- **Docker** — Docker Compose is the canonical local and self-hosted deployment path — a starter kit's first-run experience is the most important five minutes a developer spends with it, and "one command, everything runs" is the target.
- **CI/CD** — a pipeline that lints, type-checks, and tests every change before it can merge, followed by an environment-specific build-and-deploy stage. The pipeline is the enforcement mechanism for the standards described in [12_CODING_STANDARDS.md](12_CODING_STANDARDS.md).
- **Monitoring** — structured logs, error tracking, and AI usage/cost dashboards, designed to be pluggable (e.g., Sentry-compatible) rather than tied to one vendor, per [01_PRD.md's](01_PRD.md#13-non-functional-requirements) non-functional requirements.
- **Future Kubernetes.** Once a deployment outgrows a single container per service, the same Docker images already being built become the unit Kubernetes schedules — moving to Kubernetes changes deployment topology, not application architecture. Nothing in the layers above assumes a specific orchestrator.

---

## 12. Scalability

- **Horizontal scaling.** Because the backend is stateless (JWT-based auth, no server-side session — see [Security Architecture](#9-security-architecture)), scaling out is adding identical instances behind a load balancer, not a re-architecture.
- **Caching.** Redis-backed caching targets specifically expensive-to-recompute, tolerant-of-staleness reads — dashboard aggregates, repeated AI responses to identical prompts (see [02_DATABASE.md](02_DATABASE.md#9-performance)) — rather than being applied broadly by default.
- **Queues.** Slow or non-blocking work — document ingestion for RAG, webhook delivery, outbound notification sending — is pushed to a background job queue so the request/response cycle for the action that triggered it stays fast, and so a slow downstream system (a flaky webhook endpoint) can't degrade the core API.
- **Background jobs.** Scheduled work (digesting notifications, retrying failed webhook deliveries, future partition maintenance on high-volume tables) runs on its own schedule, decoupled from user-triggered request handling.
- **Event-driven architecture (internal).** Side effects of a core action — logging an Activity when a Deal changes stage, sending a Notification, firing a Webhook — are modeled as reactions to a domain event rather than hard-coded sequentially into the Service that made the change. This keeps the originating Service (e.g., "update deal stage") focused on its own responsibility, and lets new side effects be added by subscribing to the event rather than editing that Service every time.
- **Future microservices.** The AI Layer and the RAG pipeline are the most natural candidates to extract into independently deployable services if their load profile (spiky, provider-latency-bound, potentially GPU-adjacent for local models) diverges enough from the core CRUD API to warrant it — and they're the cheapest part of the system to extract precisely _because_ they already sit behind the AI Service abstraction boundary described in [AI Architecture](#6-ai-architecture). Nothing else in the system needs to change to make that split; it's a deployment decision the architecture already accommodates.

---

## 13. Engineering Principles

1. **Single Responsibility.** Every route, controller, service, and repository does exactly one job — see [Backend Architecture](#4-backend-architecture) for what each layer's job is, and isn't.
2. **Dependency Injection.** Services receive their dependencies (repositories, the AI Service) rather than constructing them internally — this is what makes testing against fakes possible and what makes the AI provider swap described in [AI Architecture](#6-ai-architecture) a configuration change, not a code change.
3. **Composition over inheritance.** Behavior is built by composing small, focused functions and services rather than through inheritance hierarchies, which age poorly as a codebase — and a starter kit's codebase is, by design, going to be read and modified by people who didn't write it.
4. **Feature-first organization.** As detailed in [Feature Modules](#5-feature-modules) — the codebase is organized around what the system does, not around what kind of file is doing it.
5. **SOLID**, applied where it earns its keep: Single Responsibility and Dependency Inversion (via injected dependencies and the AI Provider abstraction) do the most real work here; the others are outcomes of following those two consistently rather than independent rules to chase.
6. **DRY, bounded by clarity.** Shared logic is extracted when it's genuinely the same concept in two places. Two feature modules that happen to look similar today are not automatically merged — premature abstraction across features re-couples the very boundaries [Feature Modules](#5-feature-modules) exists to keep separate.
7. **KISS.** The simplest design that satisfies the current requirement wins. Complexity is added when a real, current need demands it — see the RAG pipeline's choice of `pgvector` over a dedicated vector database as an example of this in practice.
8. **Convention over configuration.** Every feature module follows the same internal layering, every list view follows the same table pattern, every AI feature goes through the same AI Service path — so a developer's understanding of one part of the system transfers directly to the next, without needing to check whether this particular module does things differently.
9. **Design for maintainability.** Code is written for the developer who reads it next — likely someone other than its author, working in a fork — not optimized for the fewest keystrokes today.
10. **Design for AI extensibility.** Any new AI capability should be addable by registering a new tool, a new Prompt Template, or a new Provider adapter within the existing AI Layer — never by adding a new, bespoke, direct integration with a model vendor. If adding an AI feature requires touching more than the AI Layer's own boundary, that's a sign the abstraction has a gap worth fixing, not a reason to bypass it.
