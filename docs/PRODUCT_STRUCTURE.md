# AgentCRM — Project Structure

**Document Owner:** Engineering
**Status:** Draft v1.0
**Last Updated:** 2026-07-24
**Based on:** [01_PRD.md](01_PRD.md) · [02_DATABASE.md](02_DATABASE.md) · [04_ARCHITECTURE.md](04_ARCHITECTURE.md)

> **Scope note:** This document defines the physical folder layout that the architecture described in [04_ARCHITECTURE.md](04_ARCHITECTURE.md) is built inside — which folder a Route lives in, which package owns the AI Layer, where Prisma's schema sits relative to the rest of the code. It contains folder and file _names_ to make the structure concrete, but no code and no file contents. It answers "where does this go," not "how is it implemented."

---

## 0. Monorepo Tooling Decision

AgentCRM is a **pnpm workspaces + Turborepo** monorepo.

- **pnpm workspaces** link `apps/*` and `packages/*` together locally without publishing, and enforce that a package can only import what it explicitly depends on — which is what makes the architecture's layer boundaries (see [04_ARCHITECTURE.md §6](04_ARCHITECTURE.md#6-ai-architecture)) mechanically enforceable rather than just a convention: if `apps/web` never declares a dependency on `packages/database`, it _cannot_ import it, by construction.
- **Turborepo** provides the task pipeline (`build`, `lint`, `test`, `dev`) with caching across the monorepo, so running checks on a single changed package doesn't re-run everything. It's built by Vercel, pairs naturally with the Next.js frontend, and is simple enough to stay teachable — in keeping with the "boring, proven technology at the core" principle from [01_PRD.md §18](01_PRD.md#18-product-principles).

This choice is a default, not a lock-in: nothing about the folder structure below depends on Turborepo specifically, so a fork preferring Nx or plain npm workspaces can swap the task runner without reshaping the tree.

---

## 1. Root Folder Structure

```
agentcrm/
├── apps/                    # Deployable applications
│   ├── web/                 # Next.js frontend
│   └── api/                 # Express.js backend
├── packages/                # Shared code, consumed by apps/ (and each other)
│   ├── database/
│   ├── ai/
│   ├── validation/
│   ├── types/
│   ├── config/
│   ├── ui/
│   └── utils/
├── prisma/                  # Single source of truth for the database schema
│   ├── schema.prisma
│   ├── migrations/
│   └── seed/
├── docker/                  # Container definitions and local infra config
│   ├── web.Dockerfile
│   ├── api.Dockerfile
│   └── postgres/
├── scripts/                 # Repo-level automation, run outside the app runtime
│   ├── setup/
│   ├── db/
│   └── ci/
├── docs/                    # Product, architecture, and engineering documentation
├── .github/
│   └── workflows/           # CI/CD pipeline definitions
├── package.json              # Root workspace manifest + shared scripts
├── pnpm-workspace.yaml        # Declares apps/* and packages/* as workspaces
├── turbo.json                  # Task pipeline definition (build/lint/test/dev)
├── tsconfig.base.json            # Shared TypeScript compiler options
├── .eslintrc.cjs                  # Shared lint rules (see 12_CODING_STANDARDS.md)
├── .prettierrc                     # Shared formatting rules
├── .editorconfig
├── .gitignore
├── .nvmrc                          # Pinned Node version
├── .env.example                     # Documents every required env var (committed)
├── docker-compose.yml                 # Root-level — the "one command, everything runs" entry point
├── LICENSE
└── README.md
```

Two placement decisions are worth calling out explicitly, since they diverge from the most naive layout:

- **`docker-compose.yml` lives at the root**, not inside `docker/`, even though the Dockerfiles it references live in `docker/`. Compose is the first thing a new developer runs (`docker compose up`) — see [04_ARCHITECTURE.md §11](04_ARCHITECTURE.md#11-deployment-architecture) — so it stays at the most discoverable location in the repo. `docker/` holds the supporting definitions it references, not the orchestration entry point itself.
- **`prisma/` sits at the root, not inside `packages/database`**, even though `packages/database` is what the rest of the code actually imports (see [§4](#4-prisma) below). This separates "where the schema and migration history live" (a database-tooling concern, and where the Prisma CLI expects to run) from "how the rest of the monorepo consumes the database" (an application-architecture concern) — the two audiences for each are different, and conflating them would make neither folder's purpose obvious at a glance.

---

## 2. `apps/`

The two independently deployable applications described in [04_ARCHITECTURE.md §2](04_ARCHITECTURE.md#2-high-level-system-architecture). Each app is thin by design — as much shared logic as possible lives in `packages/`, so an app's own folder is mostly wiring plus its feature-specific UI or HTTP layer.

### `apps/web/` — Next.js frontend

```
apps/web/
├── app/                      # App Router — routing and layout only
│   ├── (marketing)/           # Public marketing pages
│   ├── (auth)/                 # Login, signup, invite-accept routes
│   └── (dashboard)/             # Authenticated app shell
│       ├── contacts/
│       ├── companies/
│       ├── deals/
│       ├── pipelines/
│       ├── tasks/
│       ├── ai-chat/
│       └── developer-mode/        # See 01_PRD.md §8
├── features/                  # Feature folders — mirrors apps/api's feature modules
│   ├── auth/
│   ├── contacts/
│   ├── companies/
│   ├── deals/
│   ├── pipelines/
│   ├── tasks/
│   ├── activities/
│   ├── files/
│   ├── ai-chat/
│   └── developer-mode/
├── components/                 # Shared, feature-agnostic UI primitives (shadcn/ui-based)
├── hooks/                        # App-wide hooks not specific to one feature (e.g. auth session)
├── lib/                            # API client, auth/session context, shared frontend setup
├── styles/
├── public/
├── next.config.js
├── tailwind.config.ts
├── tsconfig.json
└── package.json
```

- **`app/`** exists only to satisfy Next.js's routing convention — a route file's job is to compose a page from `features/`, not to contain feature logic itself, per [04_ARCHITECTURE.md §3](04_ARCHITECTURE.md#3-frontend-architecture).
- **`features/`** is where each domain's components, hooks, and frontend-local logic actually live, one folder per feature, matching the backend's feature modules one-to-one so a developer working on Deals finds `apps/web/features/deals/` and `apps/api/src/features/deals/` structured the same way.
- **`components/`** holds only what's genuinely feature-agnostic (buttons, dialogs, the shared data-table primitive) — a component that only makes sense for one feature belongs inside that feature's folder, not here.
- **`lib/`** is the frontend's equivalent of the "Services" client layer from [04_ARCHITECTURE.md §3](04_ARCHITECTURE.md#3-frontend-architecture) — the single place that knows the API's request/response shapes.

### `apps/api/` — Express.js backend

```
apps/api/
├── src/
│   ├── features/               # One folder per feature module
│   │   ├── auth/
│   │   ├── organizations/
│   │   ├── contacts/
│   │   ├── companies/
│   │   ├── deals/
│   │   ├── pipelines/
│   │   ├── tasks/
│   │   ├── activities/
│   │   ├── files/
│   │   ├── ai/
│   │   ├── rag/
│   │   ├── tools/
│   │   ├── notifications/
│   │   └── settings/
│   ├── middleware/               # auth, org-context, rate-limit, error handler
│   ├── config/                     # Env loading + validation at startup
│   ├── utils/
│   └── server.ts                     # Application entrypoint
├── tests/
├── tsconfig.json
└── package.json
```

- **`src/features/<name>/`** is the physical home of the layered structure from [04_ARCHITECTURE.md §4](04_ARCHITECTURE.md#4-backend-architecture) — each feature folder contains its own routes, controller, service, and repository, so the full request path for one feature is readable in one place rather than spread across `routes/`, `controllers/`, `services/` top-level buckets.
- **`middleware/`** holds cross-cutting concerns applied _before_ a request reaches a feature — this is intentionally separate from any single feature folder because it isn't owned by one feature.
- **`ai/`, `rag/`, and `tools/`** are feature folders like any other from the backend's point of view — they expose routes/controllers where needed (e.g., the Developer Mode Playground endpoint) — but internally they delegate to the shared `packages/ai` package rather than containing the AI Layer's actual logic. This split matters: see [§3](#3-packages).

---

## 3. `packages/`

Shared code that more than one app (or more than one backend feature) depends on. Each package is a real workspace package with its own `package.json` — not a loose folder of shared files — so dependencies between packages are explicit and enforced by pnpm, not implicit.

| Package                   | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **`packages/database`**   | The only package permitted to import the generated Prisma Client. Wraps it behind repository-friendly exports so `apps/api`'s Repository layer (see [04_ARCHITECTURE.md §4](04_ARCHITECTURE.md#4-backend-architecture)) depends on this package, never on `prisma/` or `@prisma/client` directly. This is what makes "only Repositories touch the database" an enforceable dependency rule, not just a documented convention.                                                                                                                                                              |
| **`packages/ai`**         | The AI Layer from [04_ARCHITECTURE.md §6](04_ARCHITECTURE.md#6-ai-architecture) — AI Service, Model Router, and Provider adapters (`openai/`, `claude/`, `gemini/`, `local/`), plus the Tool Registry contract from [§7](04_ARCHITECTURE.md#7-tool-calling-architecture). Living in its own package (not inside `apps/api/src/features/ai`) makes the "no business module calls a provider SDK directly" rule structural: only this package may declare a dependency on an OpenAI/Anthropic/Gemini SDK, and pnpm's workspace linking makes that a build-time fact, not a code-review hope. |
| **`packages/validation`** | Shared schemas (e.g., what makes a Contact or Deal valid) consumed by both `apps/web`'s forms and `apps/api`'s Validation layer, so validity is defined once, per [04_ARCHITECTURE.md §3](04_ARCHITECTURE.md#3-frontend-architecture).                                                                                                                                                                                                                                                                                                                                                     |
| **`packages/types`**      | Shared TypeScript types for API request/response shapes and core domain entities — imported by `apps/web/lib` (the frontend API client) and `apps/api/src/features/*` (controllers), so a contract change is caught at compile time on both sides.                                                                                                                                                                                                                                                                                                                                         |
| **`packages/config`**     | Shared, extendable base configuration — ESLint, TypeScript, Tailwind presets — that every app and package extends rather than redefines, backing the "convention over configuration" principle in [04_ARCHITECTURE.md §13](04_ARCHITECTURE.md#13-engineering-principles).                                                                                                                                                                                                                                                                                                                  |
| **`packages/ui`**         | Shared shadcn/ui-based component primitives, kept separate from `apps/web/components` so they're reusable if a second frontend (e.g., a future standalone admin app) is ever added — deliberately thin in MVP, not a speculative design system.                                                                                                                                                                                                                                                                                                                                            |
| **`packages/utils`**      | Small, pure, stateless helpers (date formatting, ID generation) usable from either the frontend or the backend, with no business meaning of their own — see the Utilities row in [04_ARCHITECTURE.md §4](04_ARCHITECTURE.md#4-backend-architecture).                                                                                                                                                                                                                                                                                                                                       |

---

## 4. `prisma/`

```
prisma/
├── schema.prisma       # The single schema — every model described in 02_DATABASE.md
├── migrations/          # Generated, timestamped migration history
└── seed/                 # Seed script + fixture data for local/demo environments
```

This is the source of truth for the data model documented conceptually in [02_DATABASE.md](02_DATABASE.md) — schema changes are authored here and turned into migrations here. It's deliberately _not_ where the rest of the codebase reaches for database access day-to-day; that path runs through `packages/database` (see [§3](#3-packages)), keeping "define the schema" and "consume the schema" as separate concerns with separate audiences (a DB-focused PR touches `prisma/`; a feature PR touches `packages/database`'s repository exports, not the schema itself, unless it's genuinely adding a field).

`seed/` matters more than it might look: it's what makes AgentCRM's target of "a new developer running the whole stack with sample data in under 10 minutes" (see [01_PRD.md §14](01_PRD.md#14-success-metrics)) achievable — a fresh clone should have realistic Contacts, Deals, and a Pipeline to look at immediately, not an empty database.

---

## 5. `docker/`

```
docker/
├── web.Dockerfile
├── api.Dockerfile
└── postgres/
    └── init/            # Bootstrap SQL run on first container start (e.g. enabling pgvector later)
```

One Dockerfile per deployable app, kept in a shared location rather than inside each app's own folder — this keeps container build concerns visibly separate from application code, and gives ops-focused contributors (and the CI/CD pipeline in [`.github/workflows`](#8-configuration-files)) one place to look for every image definition. `postgres/init/` is where the eventual `pgvector` extension gets enabled on container startup once [08_RAG.md](08_RAG.md)'s RAG layer graduates from future scope to implemented — see [02_DATABASE.md §8](02_DATABASE.md#8-rag-data).

The root-level `docker-compose.yml` (see [§1](#1-root-folder-structure)) references the Dockerfiles here plus the Postgres image, wiring `apps/web`, `apps/api`, and the database together for local and self-hosted use, per [04_ARCHITECTURE.md §11](04_ARCHITECTURE.md#11-deployment-architecture).

---

## 6. `scripts/`

```
scripts/
├── setup/       # First-run bootstrap: env file generation, dependency checks
├── db/           # Thin wrappers around Prisma commands (migrate, seed, reset)
└── ci/            # Scripts invoked by GitHub Actions, runnable locally too
```

Anything here runs _outside_ the application runtime — nothing in `scripts/` is imported by `apps/` or `packages/` at runtime. Splitting `db/` out from raw `prisma` CLI calls scattered in `package.json` gives the reset/seed/migrate flow one home, and keeping `ci/` as real scripts (rather than logic embedded directly in YAML) means a CI step can be run and debugged locally with the same command the pipeline uses — a workflow file should call a script, not contain one.

---

## 7. `docs/`

Already populated with the numbered documents this structure is derived from: [01_PRD.md](01_PRD.md), [02_DATABASE.md](02_DATABASE.md), `03_API.md`, [04_ARCHITECTURE.md](04_ARCHITECTURE.md), `05_UI.md`, `06_AI.md`, `07_TOOLS.md`, `08_RAG.md`, `09_SECURITY.md`, `10_DEPLOYMENT.md`, `11_TESTING.md`, `12_CODING_STANDARDS.md`, plus this document. The numeric prefixes are a deliberate reading order for a new contributor — product context first, then data, then architecture, then structure, then subsystem-specific depth — not an arbitrary sort.

---

## 8. Configuration Files

| File                                                  | Purpose                                                                                                                                                                                                                                      |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`package.json`** (root)                             | Declares the workspace, shared devDependencies (TypeScript, ESLint, Prettier, Turborepo), and top-level scripts (`dev`, `build`, `lint`, `test`) that Turborepo fans out to every app/package.                                               |
| **`pnpm-workspace.yaml`**                             | Declares `apps/*` and `packages/*` as workspace members — this is the file that makes internal packages installable-by-reference instead of published.                                                                                       |
| **`turbo.json`**                                      | Defines the task pipeline and caching rules (e.g., `build` depends on its package's own dependencies having built first).                                                                                                                    |
| **`tsconfig.base.json`**                              | Shared compiler options every app/package's own `tsconfig.json` extends, so TypeScript behavior is consistent monorepo-wide (also exposed via `packages/config` for anything needing it as a dependency rather than a root-relative extend). |
| **`.eslintrc.cjs` / `.prettierrc` / `.editorconfig`** | Enforce the conventions documented in `12_CODING_STANDARDS.md` automatically, in CI and in-editor, rather than relying on review comments.                                                                                                   |
| **`.gitignore`**                                      | Excludes `node_modules`, build output, `.env*` (except `.env.example`), and local Docker volumes.                                                                                                                                            |
| **`.nvmrc`**                                          | Pins the Node.js version so "works on my machine" isn't a version mismatch.                                                                                                                                                                  |
| **`LICENSE`**                                         | The open-core license governing the public repository, per the Monetization Strategy in [01_PRD.md §16](01_PRD.md#16-monetization-strategy).                                                                                                 |
| **`README.md`**                                       | The first file a new developer or evaluator reads — quick start, stack summary, links into `docs/`.                                                                                                                                          |

---

## 9. Environment Files

Environment configuration follows the same "one clear owner per concern" rule as everything else in this structure:

- **`.env.example`** (root, committed) — documents every environment variable used anywhere in the monorepo (`DATABASE_URL`, `JWT_SECRET`, AI provider keys, object storage credentials), grouped by which app/package consumes it. This is the file a new developer copies to get started, and the file that changes whenever a new required variable is introduced — keeping it accurate is treated as part of the PR that introduces the variable, not a follow-up.
- **`.env`** (root, gitignored) — the actual local values, primarily consumed by `docker-compose.yml` for service configuration (e.g., the Postgres credentials shared between the `api` container and the `postgres` container).
- **`apps/api/.env`** (gitignored) — backend-specific runtime secrets not needed by Docker Compose directly, loaded and validated at startup by `apps/api/src/config` per the Configuration layer responsibility in [04_ARCHITECTURE.md §4](04_ARCHITECTURE.md#4-backend-architecture) — the app fails fast at boot if a required variable is missing, rather than failing confusingly on first use.
- **`apps/web/.env.local`** (gitignored) — frontend-specific values, limited to what Next.js's public/client-exposed conventions require; anything secret (API keys, provider credentials) deliberately never lives here, since frontend env values can end up in the client bundle.

No secret is ever read directly from `process.env` deep inside feature code in either app — every environment variable is resolved once, in each app's `config` layer, and passed down from there. This is the same principle as [04_ARCHITECTURE.md §4's](04_ARCHITECTURE.md#4-backend-architecture) Configuration row: config has one source of truth per app, not a scattering of direct `process.env` reads.

---

## 10. Why This Shape Holds Together

Every folder above answers back to a decision already made in [04_ARCHITECTURE.md](04_ARCHITECTURE.md) or [02_DATABASE.md](02_DATABASE.md) — this structure isn't a separate set of opinions, it's those documents made physical:

- **Feature-based `features/` folders in both apps** are the direct expression of [04_ARCHITECTURE.md §5](04_ARCHITECTURE.md#5-feature-modules)'s feature-first organization — and because they mirror each other by name across `apps/web` and `apps/api`, "where does Deals logic live" has one obvious answer on either side of the stack.
- **`packages/database` and `packages/ai` as mandatory chokepoints** turn the architecture's two most important invariants — tenant-scoped data access, and no direct provider SDK calls — from documented rules into dependency-graph facts that pnpm enforces at install time.
- **A monorepo, not separate repos,** keeps `packages/types` and `packages/validation` genuinely shared rather than published-and-versioned-and-drifted, which matters most for a starter kit expected to be forked as one coherent unit, not assembled from independently versioned pieces.
- **Nothing here is exotic.** No custom build tooling, no bespoke module resolution — a developer who's used pnpm and Turborepo once before should feel oriented in this repo within minutes, in keeping with [01_PRD.md's](01_PRD.md#4-goals) developer-experience goal.
