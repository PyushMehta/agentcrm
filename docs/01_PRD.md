# AgentCRM — Product Requirements Document

**Document Owner:** Product
**Status:** Draft v1.0
**Last Updated:** 2026-07-24

---

## 1. Vision

AgentCRM is the open-source starter kit for building AI-native CRMs. Where legacy CRMs (Salesforce, HubSpot) were built as forms-and-fields databases with AI bolted on afterward, AgentCRM is architected from the ground up around AI agents as first-class citizens — every contact, deal, and interaction is designed to be readable, actionable, and automatable by an LLM, not just a human sales rep.

We are not building a CRM product. We are building the **reference implementation** — the codebase that developers, agencies, and indie founders fork, rebrand, and ship as their own CRM in days instead of months. Success looks like AgentCRM becoming to AI CRMs what Cal.com is to scheduling and Supabase is to backends: the default starting point everyone builds on.

**AgentCRM is explicitly not trying to out-feature Salesforce.** Its primary purpose is to be the best available reference for _learning and teaching modern AI-native SaaS engineering_ — backend architecture, LLM orchestration, function calling, RAG, and multi-tenant SaaS design — through a real, working product rather than a toy demo. Being sellable as a commercial starter template is a deliberate secondary goal, not the driver of scope decisions: when the two conflict, we optimize for a codebase that is legible and instructive over one that is maximally feature-rich.

## 2. Problem Statement

- **Existing CRMs are closed and rigid.** Salesforce, HubSpot, and Pipedrive are SaaS black boxes. You can't self-host them, deeply customize their data model, or embed them inside another product.
- **Existing open-source CRMs are pre-AI.** Tools like Twenty, EspoCRM, and SuiteCRM have solid CRUD foundations but treat AI as a plugin, not an architecture — no native agent memory, no AI-first workflows, no LLM-callable data layer.
- **Developers who want to sell a "CRM for X industry"** (real estate, agencies, recruiters, coaches) currently have to build one from scratch: auth, data model, pipeline UI, email sync, billing — 3-6 months of undifferentiated engineering before they can even start on their niche value-add.
- **AI agents need structured business context** to be useful (a sales assistant agent needs to read/write deals, contacts, and notes) but most CRMs expose no clean API or agent-friendly data contracts, forcing brittle scraping or custom integrations.

AgentCRM removes this cost by providing a production-grade, AI-native foundation that's free to fork and fast to customize.

## 3. Goals

| Goal                                 | Description                                                                                                             |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| **G1 — Best-in-class starter kit**   | Ship a codebase so clean and complete that forking it is obviously faster than building from scratch.                   |
| **G2 — AI-native by default**        | AI features (summarization, lead scoring, next-best-action, agent chat) are core architecture, not add-ons.             |
| **G3 — Commercially forkable**       | Permissive licensing, white-label-ready, no hard-coded branding, easy to re-skin and resell.                            |
| **G4 — Developer experience**        | Fast local setup (<10 min), clear docs, sane defaults, minimal config sprawl.                                           |
| **G5 — Production-grade, not a toy** | Auth, multi-tenancy, billing hooks, and data integrity are real — not stubbed out — from day one.                       |
| **G6 — Community-driven growth**     | Become the reference AI CRM template referenced in "awesome" lists, YC-style starter kit roundups, and dev communities. |

## 4. Target Audience

1. **Indie developers / solo founders** who want to launch a niche vertical CRM (e.g., "CRM for real estate agents") without building infrastructure from scratch.
2. **Digital agencies** that build and resell custom CRMs/client portals for their customers and need a reusable, white-labelable base.
3. **Early-stage startups** whose product _is_ a CRM-adjacent tool and need to move fast pre-PMF.
4. **Freelance developers** taking client contracts for "build me a CRM" and wanting a paid or open-source accelerator.
5. **AI tooling enthusiasts / OSS contributors** interested in agent-native application architecture as a reference pattern beyond CRM itself.

## 5. User Personas

### Persona 1 — "Dev-Founder Dara"

Solo technical founder, ex-SaaS engineer, building a niche CRM for a specific vertical (e.g., freelance recruiters). Wants to launch an MVP in weeks, not months. Comfortable with Next.js/TypeScript, wants clean abstractions she can rip out and replace. Buys premium templates/boilerplates regularly (e.g., ShipFast, SaaS Pegasus).

### Persona 2 — "Agency Alex"

Runs a 5-person dev agency that builds custom internal tools for SMB clients. Needs to stand up a branded CRM for a client in 1-2 weeks, fully white-labeled, with client-specific customizations (custom fields, pipelines). Cares about multi-tenancy, easy theming, and low maintenance overhead per client.

### Persona 3 — "Operator Omar"

Non-technical or semi-technical small business owner / sales manager who wants a lightweight CRM with built-in AI assistance (auto-draft follow-ups, summarize calls, score leads) without paying HubSpot's enterprise prices. Uses a hosted/managed version of AgentCRM rather than self-hosting.

### Persona 4 — "Contributor Chen"

Open-source engineer interested in AI-agent application patterns. Doesn't necessarily need a CRM but wants to study/contribute to a well-architected example of "LLM-native app design." Drives GitHub stars, PRs, and ecosystem credibility.

## 6. Core Features

- **Contact & Company Management** — unified records with custom fields, tags, and relationship mapping.
- **Pipeline / Deal Management** — configurable stages, kanban + list views, drag-and-drop.
- **Activity Timeline** — unified log of emails, calls, notes, meetings, and system events per contact/deal.
- **Task & Follow-up Management** — reminders, due dates, assignment, recurring tasks.
- **AI-Assisted Email Drafting** — generate context-aware email drafts for a contact/deal, with copy-to-clipboard and manual send; full inbox sync is a future capability (see [Future Scope](#9-future-scope)).
- **Notes & Attachments** — rich-text notes, file uploads, linked to any record.
- **Multi-tenant Workspaces** — org/team isolation, role-based access control (Admin, Manager, Rep, Read-only).
- **Custom Fields & Objects** — schema-flexible so forks can adapt the data model to their vertical without core changes.
- **Search & Filtering** — full-text and structured filtering across contacts, deals, and activities.
- **Dashboards & Reporting** — pipeline value, conversion rates, activity volume, per-rep performance.
- **REST API & Webhooks** — a documented REST API (MVP standard, chosen for simplicity, learnability, and alignment with an Express.js-style backend) plus outbound webhooks for integration with external tools and automation platforms (Zapier/Make/n8n). GraphQL is intentionally excluded from MVP; see Future Scope.
- **Import/Export** — CSV import with field mapping; full data export for portability.

## 7. AI Features

- **AI Inbox Summarization** — auto-summarize long email threads and call transcripts into a digestible timeline entry.
- **Conversational Agent Chat ("Ask your CRM")** — natural-language query interface over CRM data ("Which deals are stalling?", "Draft a follow-up to Acme Corp").
- **Auto-drafted Follow-ups** — AI-generated email/message drafts based on context, tone, and deal stage. In MVP, drafts are copy-to-clipboard and manually sent by the user; automated/direct sending is a future capability (see Future Scope).
- **Lead Scoring & Prioritization** — AI-assigned scores based on engagement signals, firmographic data, and historical conversion patterns.
- **Next-Best-Action Suggestions** — contextual recommendations surfaced on contact/deal views ("This deal has been idle 14 days — suggest a check-in").
- **Meeting Notes & Call Transcription** — ingest call recordings/transcripts, auto-generate structured notes and action items.
- **Agent-Callable API Layer (MCP-style)** — a well-defined tool/function-calling schema so external AI agents (Claude, custom agents) can read/write CRM data safely and predictably.
- **Data Enrichment** — auto-enrich contact/company records from public data on creation.
- **Smart Duplicate Detection** — AI-assisted merge suggestions for duplicate contacts/companies.

## 8. Developer Mode

AgentCRM is not only a CRM — it is a **developer platform**. Developer Mode is the admin surface that lets a developer or technical operator customize the AI behavior, integrations, and internals of a deployed instance without touching source code. It is the primary mechanism that keeps forks maintainable: configuration lives in Developer Mode, not in scattered code edits, so upstream updates can be pulled without merge conflicts.

Developer Mode is organized into the following modules:

| Module                        | Purpose                                                                                                                                       | MVP status                                      |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| **API Keys**                  | Generate/revoke scoped API keys per workspace; view usage per key.                                                                            | MVP                                             |
| **Environment Variables**     | View/edit non-secret runtime config (feature toggles, default model, rate limits) from the UI instead of `.env` file edits.                   | MVP                                             |
| **Prompt Management**         | View and edit the system prompts behind each AI feature (summarization, chat, drafting) as versioned, named templates.                        | MVP (basic — read/edit; versioning is post-MVP) |
| **AI Model Configuration**    | Choose which LLM provider/model powers each AI feature (e.g., chat vs. summarization can use different models); set temperature/token limits. | MVP                                             |
| **AI Playground**             | Interactive sandbox for testing prompts and inspecting AI behavior before it ships. See dedicated section below.                              | MVP                                             |
| **Logs**                      | Structured log viewer for AI calls (prompt, response, latency, cost) and system events, filterable by workspace/feature/date.                 | MVP (basic viewer)                              |
| **Webhook Configuration**     | Register outbound webhook endpoints and select trigger events (deal stage change, new contact, etc.).                                         | Post-MVP                                        |
| **Tool Registry**             | Browse and enable/disable the functions/tools exposed to the AI agent layer (e.g., `create_task`, `update_deal_stage`).                       | Post-MVP                                        |
| **Function Calling Explorer** | Step-through view of a given AI interaction's tool-call chain — which tools were invoked, with what arguments, and what they returned.        | Post-MVP                                        |
| **Feature Flags**             | Toggle experimental or premium features per workspace without a deploy.                                                                       | Post-MVP                                        |

The MVP ships a lean but real Developer Mode (API Keys, Environment Variables, basic Prompt Management, AI Model Configuration, AI Playground, and a basic Log viewer). The remaining modules (Webhook Configuration, Tool Registry, Function Calling Explorer, Feature Flags) are fully specified here so the architecture accommodates them from day one, but are built post-MVP to keep the initial build achievable (see MVP Philosophy in [MVP Scope](#10-mvp-scope)).

### AI Playground

The AI Playground is the centerpiece of Developer Mode and is aimed primarily at developers extending or debugging the starter kit, not end-user CRM operators. It lets a developer:

- Write and run a prompt directly against the configured AI Service (see [AI Architecture Principles](#9-ai-architecture-principles)), outside of any specific CRM feature.
- Select which model/provider to test against (e.g., compare Claude vs. GPT vs. a local model on the same prompt).
- Inspect the exact, fully-assembled prompt sent to the model, including injected CRM context.
- View any tool calls the model made, with their arguments and returned results.
- View the raw AI response alongside the CRM-facing rendered output.
- View latency, token usage (input/output), and estimated cost for the request.

The Playground exists so that adding or tuning an AI feature never requires round-tripping through the full CRM UI to see what a prompt actually does.

## 9. AI Architecture Principles

**No business module in AgentCRM is permitted to call an LLM provider SDK (OpenAI, Anthropic, Gemini, etc.) directly.** All AI functionality — inbox summarization, chat, drafting, lead scoring — routes through a single, centralized abstraction layer:

```
CRM Business Module
        ↓
    AI Service
        ↓
   Model Router
        ↓
    Provider  (OpenAI / Claude / Gemini / local model)
        ↓
      Tools    (function-calling / tool execution)
        ↓
    Response
```

- **AI Service** is the only entry point business modules are allowed to call. It exposes intent-level functions (`summarizeThread()`, `draftFollowUp()`, `scoreLead()`), not raw completion calls.
- **Model Router** resolves which provider/model handles a given request, based on the AI Model Configuration set in Developer Mode (per-feature, per-workspace).
- **Provider** adapters normalize each vendor's API into a common internal interface, so adding a new provider (or a self-hosted/local model) means writing one adapter, not touching every feature.
- **Tools** are the function-calling layer — the registered, permissioned functions an AI request may invoke against CRM data (see Tool Registry in Developer Mode).

**Why this matters:**

- **Provider portability** — swapping or A/B testing OpenAI, Claude, Gemini, or a local model requires no changes to business logic.
- **Centralized logging & cost tracking** — every AI call passes one choke point, making the Developer Mode Logs and Playground possible without per-feature instrumentation.
- **Centralized prompt management** — prompts are owned by the AI Service layer, not duplicated across features, enabling the Prompt Management module.
- **Testability** — business logic can be tested against a mocked AI Service without hitting a real model or network.
- **Consistent safety/guardrails** — rate limiting, PII redaction, and opt-out enforcement (per FR-11, FR-8) are implemented once, centrally, instead of per-feature.

This is treated as an architectural invariant, not a guideline: code review should reject any PR that imports a provider SDK outside the AI Service layer.

## 10. MVP Scope

**MVP Philosophy:** the MVP is deliberately small. The target is a scope one developer can realistically build, end-to-end, in a few months — not a feature-complete CRM. Anything that is not required to demonstrate the core thesis (a real CRM, architected AI-first, customizable without code changes) is pushed to Future Scope by default. When in doubt, cut it from MVP.

**In scope for v1.0:**

- Auth (email/password + OAuth), multi-tenant workspaces, RBAC (Admin/Member roles only)
- Contacts, Companies, Deals/Pipeline (single default pipeline, configurable stages)
- Activity timeline (notes, tasks, manual log entries)
- Task management with due dates and reminders
- Basic dashboard (deal count, pipeline value, stage breakdown)
- CSV import/export
- REST API only, with API-key auth (no GraphQL — see [API Strategy note](#6-core-features))
- AI features: Inbox/thread summarization, AI chat over CRM data, AI-drafted email follow-ups (copy-to-clipboard + manual send only, no automated sending)
- Developer Mode (MVP subset): API Keys, Environment Variables, basic Prompt Management, AI Model Configuration, AI Playground, basic Logs — see [Developer Mode](#8-developer-mode)
- White-label theming (logo, colors, product name via config — no code changes required)
- Self-hosting via Docker Compose + documented cloud deploy path (e.g., Vercel + hosted Postgres)

**Explicitly out of scope for MVP** (see Future Scope):

- Full email integration: Gmail/Outlook sync, IMAP/SMTP, two-way sync, and automated sending
- GraphQL API
- Visual AI Workflow Builder
- Advanced Developer Mode: Webhook Configuration, Tool Registry, Function Calling Explorer, Feature Flags
- Call transcription / voice
- Custom objects / dynamic schema builder
- Advanced reporting/BI
- Marketplace/plugin system
- Mobile apps

## 11. Future Scope

- **Full email integration** — two-way Gmail/Outlook sync via IMAP/SMTP or provider APIs, threaded conversation view, and automated/direct sending of AI-drafted messages (MVP ships draft-generation with manual copy/send only — see [AI Features](#7-ai-features)).
- **GraphQL API** — offered alongside REST for consumers that prefer a typed query layer; REST remains the primary, documented interface (see [Core Features](#6-core-features)).
- Call/meeting transcription and AI-generated action items
- Custom objects and dynamic schema editor (no-code field/entity builder)
- Multi-pipeline support with per-team pipelines
- Advanced RBAC (custom roles, field-level permissions)
- Plugin/extension marketplace for verticals (real estate, recruiting, agencies)
- Native mobile apps (iOS/Android)
- **Visual AI Workflow Builder** _(premium feature)_ — a no-code canvas for composing multi-step AI-driven automations by chaining nodes, e.g.:

  ```
  Trigger → LLM → Tool → Condition → Database → Email
  ```

  A user could, for example, wire "New deal created" (Trigger) → "Summarize company from public data" (LLM) → "Enrich contact" (Tool) → "If deal value > $10k" (Condition) → "Update pipeline stage" (Database) → "Notify account owner" (Email). This builds directly on the AI Service / Model Router / Tools abstraction from [AI Architecture Principles](#9-ai-architecture-principles), and is positioned as a paid, premium capability in the monetization model (see [Monetization Strategy](#16-monetization-strategy)) rather than part of the open-core.

- Advanced Developer Mode modules: Webhook Configuration, Tool Registry, Function Calling Explorer, Feature Flags (see [Developer Mode](#8-developer-mode))
- Data enrichment integrations (Clearbit-style)
- Voice-based agent interface
- Billing/subscription module for SaaS forks (Stripe-integrated, ready to white-label)
- Multi-language / i18n support

## 12. Functional Requirements

| ID    | Requirement                                                                                                                                                                            |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-1  | Users can sign up, log in, and belong to one or more workspaces (organizations).                                                                                                       |
| FR-2  | Workspace admins can invite/remove users and assign roles.                                                                                                                             |
| FR-3  | Users can create, read, update, delete Contacts, Companies, and Deals.                                                                                                                 |
| FR-4  | Deals move through configurable pipeline stages via drag-and-drop or API.                                                                                                              |
| FR-5  | All records support notes, tasks, and file attachments.                                                                                                                                |
| FR-6  | System logs an immutable activity timeline per record (creates, updates, stage changes, AI actions).                                                                                   |
| FR-7  | Users can query CRM data via natural-language chat; responses are grounded in actual workspace data (no hallucinated records).                                                         |
| FR-8  | AI-generated content (summaries, drafts) is clearly labeled as AI-generated and requires explicit user action to send/save.                                                            |
| FR-9  | System exposes a documented REST API with scoped API keys per workspace.                                                                                                               |
| FR-10 | System supports CSV import with column mapping and duplicate detection, and full data export.                                                                                          |
| FR-11 | All AI features must degrade gracefully (CRM remains fully usable) if the LLM provider is unavailable or unconfigured.                                                                 |
| FR-12 | White-label configuration (name, logo, colors, domain) is achievable via environment/config, not source edits.                                                                         |
| FR-13 | System supports role-based visibility (Admin sees all; Member sees assigned/team records per config).                                                                                  |
| FR-14 | All AI functionality is invoked exclusively through the AI Service abstraction layer (AI Service → Model Router → Provider → Tools); no business module calls a provider SDK directly. |
| FR-15 | AI-drafted emails are copy-to-clipboard and manually sent by the user in MVP; the system does not send email on a user's behalf automatically.                                         |
| FR-16 | Developers can configure API keys, environment variables, per-feature AI model selection, and prompt templates via Developer Mode without editing source code.                         |

## 13. Non-Functional Requirements

| Category                 | Requirement                                                                                                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Performance**          | Core CRUD views (contact list, pipeline board) load in <1.5s for workspaces up to 10k records.                                                                         |
| **Scalability**          | Data model and infra support multi-tenant scaling to thousands of workspaces without schema redesign.                                                                  |
| **Security**             | Workspace data isolation enforced at the database/query layer, not just application logic; encrypted secrets/API keys at rest.                                         |
| **Reliability**          | 99.5%+ uptime target for the hosted reference deployment; AI feature failures must not cascade into core CRM downtime.                                                 |
| **Portability**          | Fully self-hostable via Docker; no hard dependency on a single cloud vendor.                                                                                           |
| **Extensibility**        | Core modules (auth, data model, AI layer) are cleanly separated so forks can swap providers (e.g., different LLM, different email provider) with minimal blast radius. |
| **Maintainability**      | Codebase follows consistent conventions, is typed end-to-end, and includes automated tests for core flows.                                                             |
| **Compliance-readiness** | Data export/delete capabilities support basic GDPR-style data portability and right-to-erasure from day one.                                                           |
| **Observability**        | Structured logging and error tracking hooks included by default (pluggable, e.g., Sentry-ready).                                                                       |

## 14. Success Metrics

**Product/OSS traction:**

- GitHub stars, forks, and active contributors within 6 months of public launch
- Number of documented "built with AgentCRM" community projects
- Time-to-first-successful-local-run for a new developer (<10 minutes target)

**Adoption/usage (for hosted/managed offering, if launched):**

- Signup → first workspace with 10+ contacts (activation rate)
- Weekly active workspaces
- AI feature adoption rate (% of active workspaces using AI chat/summarization weekly)

**Commercial (monetization layer):**

- Number of paid forks/licenses or hosted subscriptions
- MRR from managed hosting / premium modules
- Agency partner adoptions (white-label deployments)

**Quality:**

- Core flow test coverage (%)
- Critical bug count / time-to-resolution post-release

## 15. Risks

| Risk                                                            | Impact                                                                                                 | Mitigation                                                                                                                          |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| **AI cost unpredictability**                                    | LLM API costs scale with usage and could make self-hosting/hosting expensive at scale.                 | Make LLM provider pluggable/configurable; cache and rate-limit AI calls; allow BYO API key.                                         |
| **Feature creep diluting "starter kit" identity**               | Trying to be a full CRM competitor bloats the codebase and hurts forkability.                          | Maintain strict MVP discipline; push advanced features to plugins/future scope, not core.                                           |
| **Data privacy concerns with AI features**                      | Sending customer PII to third-party LLM providers raises compliance concerns for regulated industries. | Document data flow clearly; support self-hosted/local LLM option; make AI features opt-in per workspace.                            |
| **Low differentiation vs. existing OSS CRMs (Twenty, EspoCRM)** | Market may not perceive "AI-native" as sufficiently different.                                         | Lead with concrete AI-agent-callable API and genuinely agent-first UX, not just "AI chat bolted on."                                |
| **Maintenance burden as a starter kit**                         | Forks diverge quickly; upstream fixes/security patches are hard to propagate.                          | Modular architecture, clear upgrade guide, semantic versioning, changelog discipline.                                               |
| **Licensing/monetization tension**                              | Being too open reduces commercial upside; being too closed kills OSS adoption.                         | Adopt a clear open-core model (see Monetization Strategy) decided early and communicated transparently.                             |
| **Security vulnerabilities in multi-tenant data isolation**     | A single bug could leak cross-tenant data — severe trust/reputation damage.                            | Enforce tenant isolation at the query/ORM layer with mandatory scoping, plus automated tests specifically for cross-tenant leakage. |

## 16. Monetization Strategy

AgentCRM follows an **open-core model**:

1. **Open-source core (free, permissive license — e.g., MIT/AGPL)**
   - Full CRM functionality, self-hostable, includes baseline AI features (BYO LLM API key).
   - Drives adoption, community contribution, and brand awareness.

2. **Premium starter kit / "Pro" template (one-time purchase)**
   - Polished, production-hardened version with billing integration pre-wired, advanced theming, extra AI workflows, and priority support — sold similarly to ShipFast/SaaS Pegasus-style boilerplates.
   - Primary near-term revenue driver.

3. **Managed hosting (SaaS subscription)**
   - "AgentCRM Cloud" — fully hosted, zero-setup version for non-technical operators (Persona: Operator Omar).
   - Tiered by workspace size / AI usage volume.

4. **Agency/white-label licensing**
   - Licensing tier for agencies deploying AgentCRM for multiple clients, with multi-instance management tooling and reduced per-seat pricing.

5. **Marketplace (future)**
   - Revenue share on third-party plugins/verticalized templates (e.g., "AgentCRM for Real Estate") built on the core.

## 17. Competitive Analysis

| Product                     | Type                     | Strengths                                 | Weaknesses vs. AgentCRM                                                        |
| --------------------------- | ------------------------ | ----------------------------------------- | ------------------------------------------------------------------------------ |
| **Salesforce**              | Closed SaaS              | Enterprise-grade, huge ecosystem          | Expensive, rigid, not self-hostable, AI (Einstein) is locked behind high tiers |
| **HubSpot**                 | Closed SaaS (freemium)   | Great UX, marketing suite                 | Not customizable at code level, pricing scales fast, closed data model         |
| **Twenty (OSS)**            | Open-source CRM          | Clean UI, modern stack, active community  | AI is not core to architecture; not designed as a resellable starter kit       |
| **EspoCRM / SuiteCRM**      | Open-source CRM          | Mature, highly configurable               | Dated tech stack (PHP), steep customization curve, no native AI layer          |
| **Attio**                   | Closed SaaS              | Great data model flexibility, modern      | Not open-source, not self-hostable, no forkability                             |
| **ShipFast / SaaS Pegasus** | Generic SaaS boilerplate | Fast time-to-market, proven revenue model | Not CRM-specific, no domain data model, no AI-native features                  |

**AgentCRM's differentiation:** the only option that is simultaneously (a) open-source and self-hostable, (b) architected AI-first rather than AI-bolted-on, and (c) explicitly packaged as a forkable/sellable starter kit rather than a finished end-user product.

## 18. Product Principles

1. **Forkable by default.** Every architectural decision should ask: "Does this make it easier or harder for someone to fork and rebrand this in a weekend?"
2. **AI-first, not AI-only.** AI accelerates workflows; it never becomes a single point of failure. The CRM must be 100% usable with AI features disabled.
3. **Boring, proven technology at the core.** Save novelty for the AI layer; the data model, auth, and infra should use well-understood, battle-tested patterns.
4. **Convention over configuration.** Sensible defaults out of the box; deep configurability available but never required to get started.
5. **Transparent data handling.** Users always know what data is sent to AI providers and can opt out per feature.
6. **Small, composable core.** Prefer clean extension points (plugins, webhooks, config) over an ever-growing monolithic core.
7. **Documentation is a feature.** A starter kit lives or dies by how fast a new developer can understand and extend it.
8. **Multi-tenant safety is non-negotiable.** Data isolation bugs are treated as security incidents, not regular bugs.
9. **Learning is the product, not a side effect.** Every module should be legible enough to teach the pattern it demonstrates (REST API design, LLM orchestration, RAG, function calling, multi-tenant SaaS) — AgentCRM competes on being understandable, not on out-featuring Salesforce.
10. **AI is provider-agnostic by construction.** No feature may call an LLM SDK directly; every AI call passes through the AI Service abstraction (see [AI Architecture Principles](#9-ai-architecture-principles)), so swapping or adding providers never touches business logic.
