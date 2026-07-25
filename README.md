# AgentCRM

An AI-native CRM Starter Kit with LLM orchestration, RAG, and AI tools.

> **Status:** Sprint 9 — RAG Knowledge Base. Multi-tenant auth (Sprint 1),
> Contacts CRUD (Sprint 2), Companies CRUD (Sprint 3), Activities &
> Timeline (Sprint 4), a full sales pipeline with Kanban board (Sprint
> 5), the AI provider/prompt/tool architecture (Sprint 6), structured AI
> Summaries (Sprint 7), AI-assisted sales recommendations (Sprint 8),
> and now a real, persistent knowledge base: upload a `.txt`/`.md`
> document, it's chunked and embedded locally, and questions get
> answered **grounded strictly in retrieved excerpts** — with cited
> sources, a similarity score per source, and an honest "I don't know"
> when nothing relevant is on file, never a fabricated answer. This is
> the first sprint where the AI layer generates from _retrieved_
> content instead of only structured CRM records, and the first sprint
> to persist anything AI-related at all (Sprints 7–8's summaries and
> recommendations are deliberately never stored — see
> [AI Summaries §Database](#ai-summaries)). Embeddings run locally too:
> `LocalModelProvider` gained a real `embed()` alongside its existing
> `complete()`, calling Ollama's `all-minilm` model (45MB, 384-dim
> vectors) — still no paid API, no API key, same provider abstraction
> Sprint 6 established, extended rather than redesigned.
> **Still no chat, agents, LangGraph, tool execution, background jobs,
> WebSockets, or streaming** — see
> [RAG Knowledge Base](#rag-knowledge-base) below and [`docs/`](docs/)
> for product and architecture documentation, starting with
> [`docs/01_PRD.md`](docs/01_PRD.md).

## Stack

| Layer    | Technology                                                   |
| -------- | ------------------------------------------------------------ |
| Frontend | Next.js (App Router) · TypeScript · Tailwind CSS · shadcn/ui |
| Backend  | NestJS · TypeScript                                          |
| Auth     | JWT (RS256, access + rotating refresh tokens) · bcrypt       |
| Database | PostgreSQL · Prisma                                          |
| Monorepo | pnpm workspaces                                              |

## Prerequisites

- [Node.js 20+](https://nodejs.org) (pinned in [`.nvmrc`](.nvmrc) — run `nvm use` if you use nvm)
- [pnpm](https://pnpm.io), enabled via Corepack (ships with Node ≥16.9): `corepack enable`
- A local PostgreSQL 16 instance — either [Docker](https://www.docker.com/) (`docker compose up -d`, see below) or a natively installed Postgres. Either way, create a database/role matching your `DATABASE_URL` (see `.env.example`).

## Getting started

```bash
# 1. Install dependencies for every app and package in the workspace.
#    This also builds packages/types (via postinstall) — apps/api and
#    apps/web both depend on its compiled output, not its source.
pnpm install

# 2. Copy environment files (see "Environment variables" below for what each does)
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local

# 3. Generate a JWT key pair for local development and paste the two
#    printed lines into apps/api/.env (replacing the placeholder values)
pnpm --filter @agentcrm/api run generate:jwt-keys

# 4. Start PostgreSQL (skip if you're pointing DATABASE_URL at an existing instance)
docker compose up -d

# 5. Apply the schema and seed the required system Roles/Permissions
pnpm db:migrate
pnpm db:seed

# 6. Run the frontend and backend (in separate terminals)
pnpm dev:web   # http://localhost:3000
pnpm dev:api   # http://localhost:4000
```

Visit `http://localhost:3000`, click **Create one** to register an
Organization + account, and you'll land on the Contacts list, ready to
create/search/filter/edit contacts, companies, activities, and deals.
`http://localhost:4000/health` should return `{"status":"ok"}`.

**`pnpm db:seed` is not optional.** The Role rows it creates (`OWNER`,
`ADMIN`, `MEMBER`) are required for registration to work — a fresh database
that hasn't been seeded will fail every `POST /auth/register` with a clear
500 error telling you to run it.

## Environment variables

Three separate `.env` files exist because each is loaded by a different
tool, from a different working directory — see
[`docs/PRODUCT_STRUCTURE.md §9`](docs/PRODUCT_STRUCTURE.md#9-environment-files)
for the full rationale.

| File                  | Loaded by                            | Contains                                                                                                                                                                                                                                                                                                                                                                                                                |
| --------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.env` (root)         | `docker-compose.yml`, the Prisma CLI | Postgres credentials, `DATABASE_URL`                                                                                                                                                                                                                                                                                                                                                                                    |
| `apps/api/.env`       | NestJS (`ConfigModule`)              | `DATABASE_URL`, `PORT`, `WEB_ORIGIN`, `NODE_ENV`, `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL_DAYS`, `BCRYPT_SALT_ROUNDS`, and (Sprint 6/7) `AI_PROVIDER` (defaults to `local`), `AI_MODEL`, `AI_TEMPERATURE`, `AI_MAX_TOKENS`, `AI_TIMEOUT_MS`, `AI_RETRY_COUNT`, `AI_STREAMING_ENABLED`, `AI_EMBEDDING_MODEL`, `OLLAMA_BASE_URL`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY` |
| `apps/web/.env.local` | Next.js                              | `NEXT_PUBLIC_API_URL`                                                                                                                                                                                                                                                                                                                                                                                                   |

`apps/api` validates its environment at startup
(`apps/api/src/config/env.validation.ts`) — the API refuses to boot if a
required variable is missing or malformed, rather than failing confusingly
on first use. This includes checking that the JWT keys look like real
PEM-encoded keys, not just that the variables are present. Every `AI_*`
variable has a default (see [AI Architecture](#ai-architecture)), so
unlike the JWT keys, none of them are actually required to boot.

## Authentication

Full design rationale: [`docs/AUTHENTICATION.md`](docs/AUTHENTICATION.md).

| Endpoint              | Auth required  | Does                                                                                                                                           |
| --------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/register` | No             | Creates a new Organization, a new User, assigns the `OWNER` role, creates the Membership, issues tokens — all in one transaction.              |
| `POST /auth/login`    | No             | Verifies credentials, issues tokens for the caller's Organization.                                                                             |
| `POST /auth/refresh`  | Refresh cookie | Rotates the refresh token and issues a new access token. Reusing an already-rotated token revokes the entire session family (theft detection). |
| `POST /auth/logout`   | Refresh cookie | Revokes the current session and clears the cookie.                                                                                             |
| `GET /auth/me`        | Access token   | Returns the caller's current user/organization/role.                                                                                           |

**Token transport:** the access token is returned in the JSON response body
(hold it in memory client-side, not `localStorage`); the refresh token is
set as an `httpOnly`, `SameSite=Lax` cookie scoped to `/auth` and is never
exposed to JavaScript. Every route except the five above requires a valid
access token by default — a new route is protected unless explicitly
decorated `@Public()`.

```bash
curl -X POST http://localhost:4000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"organizationName":"Acme Inc","name":"Ada Lovelace","email":"ada@acme.test","password":"correct-horse-battery-staple"}' \
  -c cookies.txt
```

## Contacts

Full endpoint implementation: `apps/api/src/contacts/`. Every request is
scoped to the caller's Organization automatically (taken from the
authenticated access token — never from anything client-supplied); a
Contact belonging to a different Organization is invisible and returns
`404`, not `403`, so its existence isn't leaked either.

| Endpoint               | Does                                                                     |
| ---------------------- | ------------------------------------------------------------------------ |
| `POST /contacts`       | Create a contact.                                                        |
| `GET /contacts`        | List contacts — paginated, searchable, filterable, sortable (see below). |
| `GET /contacts/:id`    | Get a single contact.                                                    |
| `PATCH /contacts/:id`  | Update a contact (partial — only send changed fields).                   |
| `DELETE /contacts/:id` | Soft-delete a contact (`deletedAt` is set; the row isn't removed).       |

All five require a valid access token (`Authorization: Bearer <token>`).

### Contact fields

`firstName`, `lastName` (required) · `email`, `phone`, `jobTitle`, `notes`,
`website`, `linkedin`, `timezone` (all optional strings) · `companyId` —
optional UUID referencing a Company owned by the same Organization (see
[Companies](#companies) below; replaces the free-text `companyName` field
from Sprint 2) · `status` — one of `LEAD | ACTIVE | INACTIVE | ARCHIVED`
(defaults to `LEAD`) · `source` — one of `WEBSITE | REFERRAL |
COLD_OUTREACH | SOCIAL_MEDIA | EVENT | OTHER` · `tags` — an array of tag
names (get-or-created automatically, scoped to your Organization; there's
no separate tag-management endpoint in this sprint).

`email`, when provided, must be unique within your Organization (not
globally) — creating or updating a contact with an email already used by
another contact in the same Organization returns `409 Conflict`.
`companyId`, when provided, must reference a Company in your
Organization — otherwise `404 Not Found` (never leaks whether a Company
exists in another Organization).

### Query parameters (`GET /contacts`)

| Param       | Type                                                                     | Default     | Notes                                                                                                           |
| ----------- | ------------------------------------------------------------------------ | ----------- | --------------------------------------------------------------------------------------------------------------- |
| `page`      | integer ≥ 1                                                              | `1`         |                                                                                                                 |
| `limit`     | integer, 1–100                                                           | `20`        |                                                                                                                 |
| `search`    | string                                                                   | —           | Matches `firstName`, `lastName`, `email`, `phone`, or the linked Company's `name` (case-insensitive substring). |
| `status`    | `LEAD \| ACTIVE \| INACTIVE \| ARCHIVED`                                 | —           |                                                                                                                 |
| `source`    | `WEBSITE \| REFERRAL \| COLD_OUTREACH \| SOCIAL_MEDIA \| EVENT \| OTHER` | —           |                                                                                                                 |
| `companyId` | UUID                                                                     | —           | Contacts belonging to one specific Company.                                                                     |
| `tags`      | comma-separated tag names                                                | —           | Matches contacts with **any** of the listed tags (OR, not AND).                                                 |
| `sortBy`    | `createdAt \| updatedAt \| firstName \| lastName`                        | `createdAt` |                                                                                                                 |
| `sortOrder` | `asc \| desc`                                                            | `desc`      |                                                                                                                 |

### Examples

```bash
TOKEN="<accessToken from login/register>"

# Create a company first, then a contact linked to it
COMPANY_ID=$(curl -s -X POST http://localhost:4000/companies \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"US Navy"}' | jq -r .id)

curl -X POST http://localhost:4000/contacts \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"firstName\":\"Grace\",\"lastName\":\"Hopper\",\"email\":\"grace@navy.mil\",\"companyId\":\"$COMPANY_ID\",\"status\":\"ACTIVE\",\"tags\":[\"VIP\"]}"

# Pagination — page 2, 10 per page
curl "http://localhost:4000/contacts?page=2&limit=10" -H "Authorization: Bearer $TOKEN"

# Search across name/email/phone/company name
curl "http://localhost:4000/contacts?search=nasa" -H "Authorization: Bearer $TOKEN"

# Filter by status and source together
curl "http://localhost:4000/contacts?status=ACTIVE&source=REFERRAL" -H "Authorization: Bearer $TOKEN"

# Filter by tags (any of)
curl "http://localhost:4000/contacts?tags=VIP,decision-maker" -H "Authorization: Bearer $TOKEN"

# Filter by company
curl "http://localhost:4000/contacts?companyId=$COMPANY_ID" -H "Authorization: Bearer $TOKEN"

# Sort by first name, ascending
curl "http://localhost:4000/contacts?sortBy=firstName&sortOrder=asc" -H "Authorization: Bearer $TOKEN"
```

Every list response has the shape:

```json
{
  "data": [/* ContactResponseDto[] */],
  "meta": {
    "total": 42,
    "totalPages": 5,
    "currentPage": 1,
    "hasNextPage": true,
    "hasPreviousPage": false
  }
}
```

## Companies

Full endpoint implementation: `apps/api/src/companies/`. Same
Organization-scoping rules as Contacts — never trusted from the client,
always taken from the access token; a Company in another Organization
returns `404`.

| Endpoint                      | Does                                                                                                                                                                                                                                                             |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /companies`             | Create a company.                                                                                                                                                                                                                                                |
| `GET /companies`              | List companies — paginated, searchable, filterable, sortable (see below).                                                                                                                                                                                        |
| `GET /companies/:id`          | Get a single company (includes `contactCount`).                                                                                                                                                                                                                  |
| `PATCH /companies/:id`        | Update a company (partial).                                                                                                                                                                                                                                      |
| `DELETE /companies/:id`       | Soft-delete a company. Contacts that reference it are **not** deleted or blocked — their `companyId` is left pointing at the (now soft-deleted) company, matching the FK's `ON DELETE SET NULL` semantics only applying to a hard delete, which this never does. |
| `GET /companies/:id/contacts` | List the Contacts belonging to this Company — paginated, same shape as `GET /contacts`.                                                                                                                                                                          |

All six require a valid access token.

### Company fields

`name` (required) · `legalName`, `website`, `domain`, `email`, `phone`,
`description`, `linkedin`, `twitter`, `addressLine1`, `addressLine2`,
`city`, `state`, `country`, `postalCode`, `timezone`, `notes` (all
optional strings) · `industry` — one of `TECHNOLOGY | FINANCE |
HEALTHCARE | RETAIL | MANUFACTURING | EDUCATION | REAL_ESTATE |
HOSPITALITY | MEDIA | CONSULTING | GOVERNMENT | NONPROFIT | OTHER` ·
`employeeCount` — integer · `annualRevenue` — integer (serialized as a
**string** in JSON responses, e.g. `"100000000"`, not a number — Postgres
`bigint` can exceed `Number.MAX_SAFE_INTEGER`, and JSON has no native
64-bit integer type, so encoding it as `number` risks silent precision
loss for large values) · `tags` — array of tag names, same
get-or-created-per-Organization behavior as Contact tags but in a
separate `CompanyTag` namespace.

`domain`, when provided, must be unique within your Organization —
creating or updating a company with a domain already used by another
company in the same Organization returns `409 Conflict`.

### Query parameters (`GET /companies`)

| Param                                   | Type                                 | Default     | Notes                                                                                 |
| --------------------------------------- | ------------------------------------ | ----------- | ------------------------------------------------------------------------------------- |
| `page`                                  | integer ≥ 1                          | `1`         |                                                                                       |
| `limit`                                 | integer, 1–100                       | `20`        |                                                                                       |
| `search`                                | string                               | —           | Matches `name`, `website`, `domain`, `email`, or `city` (case-insensitive substring). |
| `industry`                              | one of the `industry` enum values    | —           |                                                                                       |
| `country`                               | string                               | —           | Exact match.                                                                          |
| `minEmployeeCount` / `maxEmployeeCount` | integer                              | —           | Inclusive range on `employeeCount`.                                                   |
| `sortBy`                                | `createdAt \| name \| employeeCount` | `createdAt` |                                                                                       |
| `sortOrder`                             | `asc \| desc`                        | `desc`      |                                                                                       |

### Examples

```bash
TOKEN="<accessToken from login/register>"

# Create
COMPANY_ID=$(curl -s -X POST http://localhost:4000/companies \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"Vercel","domain":"vercel.com","industry":"TECHNOLOGY","employeeCount":500,"city":"San Francisco","country":"US","tags":["infra","hosting"]}' | jq -r .id)

# List, filtered by industry and employee range, sorted by employee count
curl "http://localhost:4000/companies?industry=TECHNOLOGY&minEmployeeCount=100&maxEmployeeCount=1000&sortBy=employeeCount&sortOrder=desc" \
  -H "Authorization: Bearer $TOKEN"

# Contacts belonging to a company
curl "http://localhost:4000/companies/$COMPANY_ID/contacts" -H "Authorization: Bearer $TOKEN"
```

> The examples above use [`jq`](https://jqlang.org) to extract the new
> record's `id` from the JSON response for chaining into the next
> command — optional, just for copy-pasteability; substitute manually if
> you don't have it installed.

### Contact ↔ Company relationship

```
Organization 1───* Company 1───* Contact
                       │
                       └───* CompanyTagAssignment ───* CompanyTag
```

A Company belongs to exactly one Organization; a Contact optionally
belongs to exactly one Company (nullable `companyId`, so a Contact
without a known employer is still valid); a Company can have any number
of Contacts. Deleting a Company never deletes its Contacts.

### Migration notes (Sprint 2 → Sprint 3)

Sprint 2's `Contact.companyName` (free text) is replaced by
`Contact.companyId` (a foreign key to the new `companies` table). The
migration ([`prisma/migrations/20260724120146_add_companies_module/`](prisma/migrations/20260724120146_add_companies_module/migration.sql))
is hand-written rather than Prisma-generated, specifically to preserve
existing data rather than dropping it:

1. Create the new `companies`, `company_tags`, and
   `company_tag_assignments` tables.
2. For every distinct non-null `(organization_id, company_name)` pair
   already present in `contacts`, insert one row into `companies`.
3. Backfill `contacts.company_id` by matching each contact's old
   `company_name` to the newly created company row in the same
   Organization.
4. Only then drop the now-redundant `contacts.company_name` column and
   add the `company_id` foreign key + index.

If you're upgrading an existing local database, just run `pnpm
db:migrate` (`prisma migrate deploy`) — no manual data fixing needed, any
company names you'd already typed into contacts become real Company
records automatically.

## Activities & Timeline

Full endpoint implementation: `apps/api/src/activities/`. Same
Organization-scoping rules as Contacts/Companies — never trusted from the
client, always taken from the access token; an Activity in another
Organization returns `404`.

| Endpoint                      | Does                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /activities`            | Create an Activity.                                                                                                                                                                                                                                                                                                                                        |
| `GET /activities`             | List Activities — paginated, searchable, filterable, sortable (see below). Returns top-level Activities only unless `parentActivityId` is given (see Threading below).                                                                                                                                                                                     |
| `GET /activities/:id`         | Get a single Activity.                                                                                                                                                                                                                                                                                                                                     |
| `PATCH /activities/:id`       | Update an Activity (partial).                                                                                                                                                                                                                                                                                                                              |
| `DELETE /activities/:id`      | Soft-delete an Activity.                                                                                                                                                                                                                                                                                                                                   |
| `POST /activities/:id/pin`    | Pin an Activity.                                                                                                                                                                                                                                                                                                                                           |
| `POST /activities/:id/unpin`  | Unpin an Activity.                                                                                                                                                                                                                                                                                                                                         |
| `GET /contacts/:id/timeline`  | A Contact's Activities, newest `occurredAt` first — see [Timeline architecture](#timeline-architecture).                                                                                                                                                                                                                                                   |
| `GET /companies/:id/timeline` | A Company's Activities, same shape.                                                                                                                                                                                                                                                                                                                        |
| `GET /organizations/members`  | _(new supporting endpoint, not itself an Activities route)_ Lists the caller's Organization's members as `{id, name, email}[]` — added because the frontend's "filter by User" and "@-mention a teammate" pickers had no existing way to enumerate an Organization's members. `apps/api/src/organizations/` had no HTTP surface at all before this sprint. |

All ten (the nine Activities routes plus the Organizations one) require a valid access token.

### Activity fields

`title` (required) · `content` (optional, Markdown — see
[Frontend pages](#frontend-pages)) · `type` (required) — one of `NOTE |
MEETING | CALL | EMAIL | TASK | SYSTEM_EVENT` · `status` — one of `DRAFT
| OPEN | COMPLETED | CANCELLED` (defaults to `COMPLETED` — a logged
call/note documents something that already happened; `OPEN` is for an
in-progress `TASK`; `DRAFT` is reserved for a future AI-generated
Activity pending human review, unused by anything in this sprint) ·
`visibility` — `PUBLIC` (default) or `PRIVATE` · `pinned` — boolean,
default `false` · `contactId` / `companyId` — both optional and
independently settable (a Contact, a Company, both, or neither — see
[Relationships](#contact--company--activity-relationship)) · `occurredAt`
— ISO 8601, defaults to "now" if omitted (distinct from `createdAt` — see
below) · `parentActivityId` — optional, for threaded replies (see
Threading) · `metadata` — optional arbitrary JSON object, the AI-readiness
extension point (see [AI-readiness](#ai-readiness)) · `mentionUserIds` —
optional array of User IDs to @-mention, each verified to be a live
member of the caller's Organization before being written.

`contactId`/`companyId`/`parentActivityId`, when provided, must reference
a record in your Organization — otherwise `404 Not Found`. Same for every
ID in `mentionUserIds`.

**`occurredAt` vs `createdAt`:** `createdAt` is when the database row was
written; `occurredAt` is when the real-world event happened, and is what
the timeline actually sorts and groups by. Logging this morning's call
from memory at 5pm should still place it in the timeline at the time the
call happened, not at 5pm — hence `occurredAt` being independently
settable rather than derived from `createdAt`.

### Threading (foundation)

`parentActivityId` lets an Activity be a reply to another (a Slack/
Notion-style comment thread on a logged Note or Meeting). `GET
/activities` and both Timeline endpoints return **top-level Activities
only** (`parentActivityId IS NULL`) by default, so replies don't clutter
the primary feed; fetch a specific thread with
`GET /activities?parentActivityId=<id>`. The schema, validation
(including a `400` if an Activity is set as its own parent), and this
query surface are the foundation; there is no dedicated threaded-reply
UI in this sprint.

### Attachments (schema only)

`ActivityAttachment` exists in `prisma/schema.prisma`
(`activityId`, `fileName`, `mimeType`, `fileSize`, `storageKey`,
`uploadedById`) but has **no repository, service, endpoint, or frontend
surface** — per this sprint's explicit scope ("No actual file upload
yet. Only the schema."). It's there so the eventual Files entity from
[`docs/02_DATABASE.md`](docs/02_DATABASE.md) has somewhere to attach
without another migration touching `Activity` itself.

### Query parameters (`GET /activities`)

| Param                                     | Type                                                       | Default            | Notes                                                                                   |
| ----------------------------------------- | ---------------------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------- |
| `page`                                    | integer ≥ 1                                                | `1`                |                                                                                         |
| `limit`                                   | integer, 1–100                                             | `20`               |                                                                                         |
| `search`                                  | string                                                     | —                  | Matches `title`, `content`, creator name, linked Contact name, and linked Company name. |
| `type`                                    | `NOTE \| MEETING \| CALL \| EMAIL \| TASK \| SYSTEM_EVENT` | —                  |                                                                                         |
| `status`                                  | `DRAFT \| OPEN \| COMPLETED \| CANCELLED`                  | —                  |                                                                                         |
| `visibility`                              | `PUBLIC \| PRIVATE`                                        | —                  |                                                                                         |
| `pinned`                                  | boolean                                                    | —                  |                                                                                         |
| `contactId` / `companyId` / `createdById` | UUID                                                       | —                  |                                                                                         |
| `parentActivityId`                        | UUID                                                       | _(top-level only)_ | See Threading above.                                                                    |
| `occurredFrom` / `occurredTo`             | ISO 8601                                                   | —                  | Inclusive date-range bounds on `occurredAt`.                                            |
| `sortBy`                                  | `occurredAt \| createdAt \| title`                         | `occurredAt`       |                                                                                         |
| `sortOrder`                               | `asc \| desc`                                              | `desc`             |                                                                                         |

`GET /contacts/:id/timeline` and `GET /companies/:id/timeline` support
the same `type`/`createdById`/`occurredFrom`/`occurredTo`/`pinned`
filters (the sprint's four named Timeline filters — Activity Type, User,
Date Range, Pinned) plus `page`/`limit`, always sorted newest-`occurredAt`
first; `search`, `sortBy`, and the entity-ID filters don't apply since
the entity is already fixed by the route.

### Examples

```bash
TOKEN="<accessToken from login/register>"

# Log a call against a Company
COMPANY_ID="<a company id from GET /companies>"
ACTIVITY_ID=$(curl -s -X POST http://localhost:4000/activities \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"companyId\":\"$COMPANY_ID\",\"title\":\"Discovery call\",\"type\":\"CALL\",\"content\":\"Talked about **budget** and next steps.\"}" \
  | jq -r .id)

# Pin it
curl -X POST "http://localhost:4000/activities/$ACTIVITY_ID/pin" -H "Authorization: Bearer $TOKEN"

# That Company's timeline, newest first
curl "http://localhost:4000/companies/$COMPANY_ID/timeline" -H "Authorization: Bearer $TOKEN"

# Filter the global feed: Calls only, from a date, pinned only
curl "http://localhost:4000/activities?type=CALL&occurredFrom=2026-07-01T00:00:00.000Z&pinned=true" \
  -H "Authorization: Bearer $TOKEN"

# Who can I @-mention?
curl "http://localhost:4000/organizations/members" -H "Authorization: Bearer $TOKEN"
```

### Contact ↔ Company ↔ Activity relationship

```
Organization 1───* Activity ──optional──> Contact
                       │      ──optional──> Company
                       │      ──optional──> Activity (parentActivityId — replies)
                       ├───* ActivityMention ───* User
                       └───* ActivityAttachment (schema only)
```

An Activity always belongs to exactly one Organization; `contactId` and
`companyId` are both nullable and independently settable — an Activity
can be attached to a Contact, a Company, both (e.g. a meeting with a
specific person at a company), or neither (a future Organization-wide
activity). Prisma requires the inverse `activities: Activity[]` field on
`Contact`/`Company`/`Organization` for the relation to be valid, but no
query in this codebase ever traverses it (no repository does
`include: { activities: true }` on a Contact or Company fetch) — every
timeline read goes through `ActivitiesRepository`, queried from the
Activity side and always scoped by `organizationId` first, exactly the
way `GET /contacts/:id/timeline`/`GET /companies/:id/timeline` do it.

### Timeline architecture

The "Timeline" surfaced on a Contact's or Company's details page is not
a separate table or cache — it's `GET /activities` narrowed to one
Contact or Company and always sorted newest-`occurredAt`-first:

```
Contact/Company details page
        │
        ▼
GET /contacts/:id/timeline  or  GET /companies/:id/timeline
        │  (TimelineController — see below)
        ▼
ActivitiesService.getContactTimeline / getCompanyTimeline
        │  1. assertBelongsToOrganization(id) — 404s a foreign/nonexistent
        │     Contact or Company before ever touching Activities
        │  2. delegates to the same paginated query the global feed uses,
        │     scoped by contactId/companyId
        ▼
ActivitiesRepository.findManyPaginated (organizationId always first)
```

`TimelineController` (`apps/api/src/activities/timeline.controller.ts`)
is a **separate, prefix-less controller** inside `ActivitiesModule` —
not two extra methods bolted onto `ContactsController`/
`CompaniesController`. Doing the latter would have required
`ContactsModule`/`CompaniesModule` to each import `ActivitiesModule` to
inject `ActivitiesService`, creating a _third_ circular module
dependency on top of the existing Contacts↔Companies `forwardRef` pair,
and would have meant editing two files from prior sprints for a feature
that belongs entirely to this one. The standalone controller sidesteps
both problems: `ActivitiesModule` imports `ContactsModule` and
`CompaniesModule` (to validate `contactId`/`companyId` ownership and to
serve the two timeline routes) — one-directional, no `forwardRef`
needed, since neither Contacts nor Companies import anything back from
Activities.

### AI-readiness

This sprint implements no AI behavior — no summarization, no embeddings,
no tool calling — but the schema is deliberately shaped so those land as
additive work later, not a redesign, per
[`docs/01_PRD.md` §9](docs/01_PRD.md#9-ai-architecture-principles) (no
business module calls an LLM SDK directly; everything routes through the
future AI Service):

- **`metadata` (jsonb)** on every Activity — unused today, reserved for
  embeddings references, summarization provenance, or tool-execution
  results, without another migration touching the `activities` table.
- **`status: DRAFT`** — a future AI-generated Activity (an auto-drafted
  call summary, a suggested follow-up) can land as `DRAFT` and require
  explicit human action to move it out of that state, mirroring
  [`docs/01_PRD.md` FR-8](docs/01_PRD.md#12-functional-requirements)
  ("AI-generated content... requires explicit user action").
  `createdById` still identifies who/what created it — a future
  AI-generated Activity would be attributed to a system/service account,
  not a fabricated user.
- **Structured `type`/`status`/`visibility` over free text** — an AI
  agent reasoning over a Contact's or Company's timeline reads clean
  enums and a `title`/`content` split, not text it has to parse to
  recover structure, per
  [`docs/02_DATABASE.md`](docs/02_DATABASE.md)'s "AI-readability" pillar.
- **`occurredAt` as the sort/group key** — matches how an AI summarizer
  would want to reason about "what happened, in what order," independent
  of when it happened to be logged into the system.

> **Sprint 5 update:** `Activity` gained a `dealId`/`deal` field and a
> `GET /deals/:id/timeline` endpoint — see [Deals](#deals) below for why
> Deals reuse this model instead of a separate "DealActivity" table.
> Everything on this page (fields, threading, search, filters) applies
> identically to `dealId`.

## Pipelines

Full endpoint implementation: `apps/api/src/pipelines/`. Same
Organization-scoping rules as every other module — never trusted from
the client, always taken from the access token; a Pipeline or Stage in
another Organization returns `404`.

| Endpoint                     | Does                                                                                                                                                                                                       |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /pipelines`            | Create a Pipeline. Auto-seeds it with 7 default Stages (see below) — a new Pipeline is never empty.                                                                                                        |
| `GET /pipelines`             | List Pipelines — paginated, searchable, sortable. Archived Pipelines are excluded unless `includeArchived=true`.                                                                                           |
| `GET /pipelines/:id`         | Get a single Pipeline, including all its Stages in order.                                                                                                                                                  |
| `PATCH /pipelines/:id`       | Update name/description, or archive/unarchive via `{"archived": true\|false}`.                                                                                                                             |
| `DELETE /pipelines/:id`      | Soft-delete. Not blocked by existing Deals — see [Relationships](#relationships) below for why this differs from Stage deletion.                                                                           |
| `POST /pipelines/:id/stages` | Add a Stage. Omit `order` to append at the end.                                                                                                                                                            |
| `PATCH /stages/:id`          | Update a Stage's name/`isWon`/`isLost`, or reorder it by supplying a new `order` (see [Stage reordering](#stage-reordering)). Not nested under `/pipelines` — a Stage is addressed directly by its own ID. |
| `DELETE /stages/:id`         | Delete a Stage. **Blocked with `409 Conflict`** if any non-deleted Deal is still in it — move them first.                                                                                                  |
| `GET /pipelines/:id/board`   | The Kanban board data — see [Deals](#deals) below.                                                                                                                                                         |

### Default Stages

Every new Pipeline is seeded, in one transaction, with:

```
Lead → Qualified → Demo Scheduled → Proposal Sent → Negotiation → Won → Lost
```

`Won` and `Lost` are created with `isWon`/`isLost` set — the terminal
columns that drive a Deal's status (see [Deals](#deals)). Rename, reorder,
add, or delete any of these afterward; nothing about them is special
once created except those two flags.

### Stage reordering

`PATCH /stages/:id` with a new `order` doesn't just set that one row's
`order` column — `StagesService` fetches every sibling Stage in the
Pipeline, removes the moved one, reinserts it at the requested (clamped)
position, and renumbers all of them `0..N-1` in a single
`$transaction`. This is deliberately not enforced as a database-level
unique constraint on `(pipelineId, order)`, which would make the
intermediate states of a multi-row renumbering transiently invalid —
see `prisma/schema.prisma`'s `PipelineStage` comment.

### Query parameters (`GET /pipelines`)

| Param             | Type                | Default     | Notes                    |
| ----------------- | ------------------- | ----------- | ------------------------ |
| `page`            | integer ≥ 1         | `1`         |                          |
| `limit`           | integer, 1–100      | `20`        |                          |
| `search`          | string              | —           | Matches Pipeline `name`. |
| `includeArchived` | boolean             | `false`     |                          |
| `sortBy`          | `name \| createdAt` | `createdAt` |                          |
| `sortOrder`       | `asc \| desc`       | `desc`      |                          |

## Deals

Full endpoint implementation: `apps/api/src/deals/`. Same
Organization-scoping rules as every other module.

| Endpoint                  | Does                                                                                                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /deals`             | Create a Deal.                                                                                                                                                                       |
| `GET /deals`              | List Deals — paginated, searchable, filterable, sortable (see below).                                                                                                                |
| `GET /deals/:id`          | Get a single Deal.                                                                                                                                                                   |
| `PATCH /deals/:id`        | Update a Deal (partial). **Cannot** change `pipelineId`, `stageId`, `status`, `wonAt`, `lostAt`, or `closedReason` — see [Stage transitions](#stage-transitions-drive-status) below. |
| `DELETE /deals/:id`       | Soft-delete a Deal.                                                                                                                                                                  |
| `PATCH /deals/:id/move`   | The **only** way a Deal's Stage changes. Body: `{"stageId": "...", "closedReason"?: "..."}`.                                                                                         |
| `GET /deals/:id/timeline` | A Deal's Activities — see the Sprint 5 update in [Activities & Timeline](#activities--timeline) above.                                                                               |

All seven require a valid access token.

### Deal fields

`name` (required) · `pipelineId`/`stageId` (required on create, immutable
afterward) · `companyId`/`primaryContactId` (both optional and
independent, same pattern as Activity's `contactId`/`companyId`) ·
`ownerId` (optional — defaults to the creating user; must be a live
Organization member) · `description`, `currency` (optional strings) ·
`value` — integer, serialized as a **decimal string** on the wire
(`"50000"`, not a number) for the same `bigint`-precision reason as
Company's `annualRevenue` · `probability` — integer 0–100 · `priority` —
one of `LOW | MEDIUM | HIGH | URGENT` (defaults to `MEDIUM`) ·
`expectedCloseDate` — ISO 8601 · `metadata` — arbitrary JSON, the
AI-readiness extension point (see below) · `tags` — array of tag names,
get-or-created per Organization, in their own `DealTag` namespace.

**Never accepted directly:** `status`, `wonAt`, `lostAt`, `closedReason`
— see the next section.

### Stage transitions drive status

A Deal's `status` is never set by the client — it's derived, every time,
from whichever Stage the Deal currently sits in:

```
Stage.isWon  = true  → status = WON,  wonAt  = now, lostAt = null,  closedReason = null
Stage.isLost = true  → status = LOST, lostAt = now, wonAt  = null,  closedReason = <from request, if any>
neither flag          → status = OPEN, wonAt = lostAt = null,       closedReason = null
```

This runs identically whether a Deal is **created** directly into a
Won/Lost Stage (e.g. importing historical closed deals) or **moved**
there later via `PATCH /deals/:id/move` — one private method
(`DealsService.deriveStatusFields`) is the single source of truth, so
there's no code path where a Deal's Stage and its status can disagree.
`closedReason` is only persisted when the destination Stage is
`isLost`; supplying it while moving into any other Stage is silently
ignored.

### Query parameters (`GET /deals`)

| Param                                   | Type                                                             | Default     | Notes                                                                                |
| --------------------------------------- | ---------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------ |
| `page`                                  | integer ≥ 1                                                      | `1`         |                                                                                      |
| `limit`                                 | integer, 1–100                                                   | `20`        |                                                                                      |
| `search`                                | string                                                           | —           | Matches Deal name, linked Company name, linked primary Contact name, and owner name. |
| `pipelineId` / `stageId` / `ownerId`    | UUID                                                             | —           |                                                                                      |
| `priority`                              | `LOW \| MEDIUM \| HIGH \| URGENT`                                | —           |                                                                                      |
| `status`                                | `OPEN \| WON \| LOST`                                            | —           |                                                                                      |
| `expectedCloseFrom` / `expectedCloseTo` | ISO 8601                                                         | —           | Inclusive date-range bounds on `expectedCloseDate`.                                  |
| `sortBy`                                | `name \| value \| expectedCloseDate \| createdAt \| probability` | `createdAt` |                                                                                      |
| `sortOrder`                             | `asc \| desc`                                                    | `desc`      |                                                                                      |

### The Kanban board (`GET /pipelines/:id/board`)

Not a separate materialized view — one query. `PipelinesService.getBoard`
fetches the Pipeline (with its ordered Stages) and, via
`DealsService.getBoardData`, every active Deal in that Pipeline **in a
single unpaginated query** (`DealsRepository.findAllForBoard`), then
groups the results by `stageId` in memory rather than issuing one query
per Stage/column. Each Stage in the response carries `dealCount` and
`totalValue` (the sum of its Deals' `value`, as a decimal string) — the
sprint's explicit "show deal counts, show total value per stage"
requirements.

Board Deals use a leaner `DealBoardCard` shape (no description/metadata/
tags/timestamps) to keep the payload light across every column at once —
see `apps/api/src/deals/dto/deal-board-card.dto.ts`.

```bash
TOKEN="<accessToken from login/register>"

# Create a pipeline (auto-seeds 7 default stages)
PIPELINE=$(curl -s -X POST http://localhost:4000/pipelines \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"Sales"}')
PIPELINE_ID=$(echo "$PIPELINE" | jq -r .id)
LEAD_STAGE_ID=$(echo "$PIPELINE" | jq -r '.stages[0].id')
WON_STAGE_ID=$(echo "$PIPELINE" | jq -r '.stages[] | select(.isWon) | .id')

# Create a deal in the Lead stage
DEAL_ID=$(curl -s -X POST http://localhost:4000/deals \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"pipelineId\":\"$PIPELINE_ID\",\"stageId\":\"$LEAD_STAGE_ID\",\"name\":\"Acme renewal\",\"value\":50000}" \
  | jq -r .id)

# Drag it to Won — status/wonAt derive automatically
curl -X PATCH "http://localhost:4000/deals/$DEAL_ID/move" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"stageId\":\"$WON_STAGE_ID\"}"

# The Kanban board — Won column now shows 1 deal, $50,000 total
curl "http://localhost:4000/pipelines/$PIPELINE_ID/board" -H "Authorization: Bearer $TOKEN"
```

### Relationships

```
Organization 1───* Pipeline 1───* PipelineStage
                       │                │
                       └───* Deal ──────┘
                              │  ──optional──> Company
                              │  ──optional──> Contact (primaryContactId)
                              │  ──required──> User (ownerId)
                              ├───* DealTagAssignment ───* DealTag
                              └───* Activity (via Activity.dealId)
```

A Pipeline belongs to one Organization; a Stage belongs to one Pipeline;
a Deal belongs to one Pipeline and exactly one Stage within it (enforced
in `DealsService` — a Stage from a different Pipeline is rejected the
same way a nonexistent one is, both `404`). `companyId`/`primaryContactId`
are optional and independent. Deleting a Pipeline is a plain soft-delete,
**not** blocked by its Deals (matching the Sprint 3 Company/Contact
precedent — dependents keep pointing at the deleted parent, and remain
individually reachable via `GET /deals/:id`, they just stop appearing on
any active board). Deleting a **Stage**, by contrast, **is** blocked
while it still has active Deals (`409 Conflict`) — a Deal without a
valid, visible Stage would silently vanish from the Kanban board
entirely, which is a real UX problem a soft-delete-and-move-on approach
doesn't have at the Pipeline level.

### AI-readiness

Same posture as Activities (see above) — no AI implemented, schema
shaped for it:

- **`metadata` (jsonb)** on every Deal — reserved for future deal
  scoring, AI forecasting, coaching signals, pipeline summarization, and
  next-best-action suggestions (all named explicitly in the sprint
  brief); unused by any code shipped in this sprint.
- **Deals already have a full Activity Timeline** (via `Activity.dealId`)
  — the same structured, timestamped record a future AI summarizer or
  forecaster would read over, with no additional plumbing needed once
  that lands.
- **Structured `status`/`priority` over free text**, same
  "AI-readability" rationale as every other enum in this schema.

## AI Architecture

Sprint 6 built the boundary every AI feature sits behind, per
[`docs/04_ARCHITECTURE.md` §6](docs/04_ARCHITECTURE.md): **no business
module is permitted to import an LLM vendor SDK directly.** Sprint 7
(see [AI Summaries](#ai-summaries) below) is the first feature to
actually call through it — everything routes through `apps/api/src/ai/`:

```
Business Layer (future: DealsService.summarize(), a future ChatService, ...)
       │
       ▼
   AiService            ← the ONLY entry point a business module may call
       │
       ▼
ModelRouterService       ← picks a Provider from AiConfigService (AI_PROVIDER env var)
       │
       ▼
   AIProvider            ← interface; 4 concrete adapters, one active at a time
       │
   ┌───┼────────┬─────────┐
OpenAiProvider ClaudeProvider GeminiProvider LocalModelProvider

(alongside, not in the call chain above)
PromptRegistryService + PromptBuilderService   ← template storage + rendering
ToolRegistryService                             ← declarative tool catalog
```

### Provider abstraction

`AIProvider` (`interfaces/ai-provider.interface.ts`) declares `name`,
`isConfigured()`, `complete(request)`, and — since Sprint 9 —
`embed(request)`. Four classes implement it — `OpenAiProvider`,
`ClaudeProvider`, `GeminiProvider`, `LocalModelProvider` — all
registered in `AiModule` regardless of which is active.
`ModelRouterService.resolve()` picks one by reading
`AiConfigService.provider` (from `AI_PROVIDER`), so **switching providers
is a `.env` change, never a code change** — no call site anywhere
branches on provider name.

`embed()` is the interface's first change since Sprint 6 shipped it —
added the same way `complete()`'s `responseFormat` field was added in
Sprint 7 (an additive extension, not a redesign) and specifically to
keep a promise this README made back in Sprint 6:
[AI Architecture §Designing for what's not built yet](#ai-architecture)
said "embeddings would go through the same `AIProvider` boundary as any
other model call" before there was any RAG feature to prove it. Sprint
9 is that feature — see [RAG Knowledge Base](#rag-knowledge-base) below.

As of Sprint 7, **`LocalModelProvider` is the one real implementation**
— it talks to a locally-running [Ollama](https://ollama.com) server over
HTTP (see [AI Summaries](#ai-summaries) for why Ollama, not a paid API).
`OpenAiProvider`, `ClaudeProvider`, and `GeminiProvider` are still
exactly the Sprint 6 stubs: their `complete()` throws
`NotImplementedException` (see `BaseAiProvider`) because no line of code
in this codebase makes an outbound call to any of those three vendors
yet. That every summary endpoint works today by only touching
`LocalModelProvider` — no change to `AiService`, `ModelRouterService`,
`AiSummaryModule`, or any prompt template — is the abstraction's actual
proof: adding a real `OpenAiProvider` later is "write the SDK call
inside that one file," an Open/Closed change, never an edit to a caller.

### Prompt registry

"Do not hardcode prompts inside services" is enforced structurally:
`PromptRegistryService` is the only place a `PromptTemplate`'s text is
allowed to live, seeded at startup from
`apps/api/src/ai/prompts/templates/` — one file per template, each a
plain object (`systemPrompt`, `userPromptTemplate` with `{{variable}}`
placeholders, `requiredVariables`, and — new in Sprint 7 —
`responseFormat: 'text' | 'json_object'`). Seven templates ship: five
structured-JSON summary templates (Deal, Company, Contact, Pipeline,
Activity — see [AI Summaries](#ai-summaries)) actually wired to
`AiSummaryModule`, plus two Sprint 6 leftovers (Sales Coaching, Next
Best Action) that stay `responseFormat: 'text'` and unused — reserved
for a future sprint, not deleted just because nothing calls them yet.
`PromptBuilderService` is deliberately a separate class from the
registry: the registry owns _storage and lookup_, the builder owns
_rendering_ (interpolating variables, failing fast with a clear error
if a required one is missing). `AiService.generateSummary(templateId,
variables, context)` is the real version of the "future
`summarizeDeal()`" example from Sprint 6's README — it calls
`promptRegistry.get(templateId)`, hands the template to
`promptBuilder.build(template, variables)`, and passes the result to
`modelRouter.resolve().complete(...)`, exactly the three collaborators
`AiService`'s constructor already wired up.

### Tool registry

`ToolRegistryService` is a declarative catalog only —
`ToolDefinition` has `name`, `description`, `category` (`read`/`write`),
a JSON-Schema-flavored `parameters` map, and `requiredPermission`
(mirroring the same `resource:action` strings `PermissionsGuard` already
checks elsewhere, e.g. `'deal:write'`) — and deliberately **no
`execute` field**. Eight tools ship, seeded from
`apps/api/src/ai/tools/definitions/`: `find_company`, `find_contact`,
`find_deals`, `find_activities`, `create_activity`, `create_deal`,
`update_deal`, `search_crm`. Nothing in this codebase can run one; that
absence is the point — a future tool-calling implementation adds
execution as its own reviewed change (with the arguments a model
produces validated against `parameters`, exactly like any other
untrusted input, before ever reaching a Service), rather than a
capability quietly smuggled in as a callback on this object today.

### AI configuration

Everything is an environment variable with a default, validated once at
boot in `src/config/env.validation.ts` (same pattern as every other
config value — see [Environment variables](#environment-variables)):
`AI_PROVIDER` (**defaults to `local` as of Sprint 7** — see
[AI Summaries](#ai-summaries)), `AI_MODEL` (defaults per-provider —
`qwen3:4b` for `local`), `AI_TEMPERATURE` (0–2), `AI_MAX_TOKENS`,
`AI_TIMEOUT_MS` (defaults to 45s — a 4B model on CPU is slower than a
hosted frontier model, see below), `AI_RETRY_COUNT` (0–5),
`AI_STREAMING_ENABLED`, `AI_EMBEDDING_MODEL` (reserved for a future RAG
pipeline), `OLLAMA_BASE_URL` (only consumed by `LocalModelProvider`,
defaults to `http://localhost:11434`), plus optional
`OPENAI_API_KEY`/`ANTHROPIC_API_KEY`/`GEMINI_API_KEY` for the three
still-stub providers. Every field is optional — a fresh clone with
**no** `AI_*` variables set at all still boots cleanly. Credential/
endpoint presence (never a credential's value — it's never logged or
returned over the wire) is exposed as `providerConfigured` in the API
below.

### API

| Endpoint                         | Does                                                                                                                                          |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /ai/health`                 | Returns the active provider, model, whether streaming is enabled, the AI layer's own version string, and whether that provider is configured. |
| `GET /ai/summaries/contact/:id`  | Structured AI summary of a Contact. See [AI Summaries](#ai-summaries).                                                                        |
| `GET /ai/summaries/company/:id`  | Structured AI summary of a Company.                                                                                                           |
| `GET /ai/summaries/deal/:id`     | Structured AI summary of a Deal.                                                                                                              |
| `GET /ai/summaries/pipeline/:id` | Structured AI summary of a Pipeline (stage breakdown, won/lost/open rollup).                                                                  |
| `GET /ai/summaries/activity/:id` | Structured AI summary of one Activity and the timeline around it.                                                                             |

Every route requires a valid access token (same global `JwtAuthGuard` as
every other route). `GET /ai/health` needs no fine-grained permission —
it returns configuration, not tenant data. The five summary routes are
additionally rate-limited (`@nestjs/throttler`, 20 requests/minute per
IP, scoped to `AiSummaryController` only — see
[AI Summaries](#ai-summaries)).

```bash
curl http://localhost:4000/ai/health -H "Authorization: Bearer $TOKEN"
# {"provider":"local","model":"qwen3:4b","streamingEnabled":false,"version":"1.0.0","providerConfigured":true}
```

### Database

**Still no schema change, deliberately — Sprint 7 included**, even
though it's the first sprint that generates real AI output. A summary
is computed fresh from live CRM data on every request (see
[AI Summaries](#ai-summaries)'s "Context building" section) and
returned, never persisted — there's no summary-history feature, no
"last generated at" shown anywhere but inside that one response, so a
table to store past summaries would exist to satisfy a feature that
wasn't asked for. The one place a future AI feature _does_ have
somewhere to write is `Deal.metadata` / `Activity` (already `jsonb`,
already shipped in Sprints 4–5) — reused, not duplicated. The reserved
shapes in `interfaces/conversation.interface.ts` (`ConversationState`,
`AgentWorkflowStep`) describe what a future `ai_conversations` table (or
similar) would look like _when_ a chat feature is built, so that
decision is made once, deliberately, in its own sprint — not implied
today by a table nothing writes to.

### Designing for what's not built yet

- **Streaming** — `AICompletionChunk` and the `stream` flag on
  `AICompletionRequest` already exist in the provider contract;
  `AI_STREAMING_ENABLED` is already plumbed through to `GET /ai/health`.
  No provider implements `completeStream()` yet — the shape is reserved
  so a future implementation doesn't have to touch every call site above
  it to add one.
- **Conversation state / agent workflows** —
  `interfaces/conversation.interface.ts` reserves `ConversationState`
  (organization- and user-scoped, so a future chat feature is
  multi-tenant-safe from its first line) and `AgentWorkflowStep` (a named
  node — `llm | tool | condition | database | notification` — for the
  "Visual AI Workflow Builder" future scope in
  [`docs/01_PRD.md`](docs/01_PRD.md)).
- **LangGraph** — per `docs/04_ARCHITECTURE.md` §6, an orchestration
  library like LangGraph would be invoked _inside_ the Provider
  boundary, not wired into `AiService` or any business module directly —
  it's an implementation detail of how a given provider fulfills
  `complete()`/`completeStream()`, swappable exactly like the model
  vendor itself.
- ~~**RAG**~~ — **built, Sprint 9.** See
  [RAG Knowledge Base](#rag-knowledge-base) below — retrieval sits in
  front of `PromptBuilderService` exactly as predicted here (a
  `RetrievalService` result becomes the `{{context}}` prompt variable),
  and embeddings go through the same `AIProvider` boundary as any other
  model call, via the new `embed()` method above. Left this bullet in
  place, struck through, rather than deleting it — it's a record that
  the architecture was actually designed for this before it existed,
  not retrofitted.
- **Function/tool calling** — `AICompletionRequest.tools` and
  `AIToolCall` already exist in the provider contract; `ToolRegistryService`
  already has the catalog. What's missing is an executor that validates
  a model's tool-call arguments against `ToolDefinition.parameters` and
  dispatches to the real Service method, carrying the _acting user's_
  permissions, not the AI's own standing authority — deliberately not
  built this sprint.

## AI Summaries

Sprint 7. The first feature that actually calls a model — every other
AI-adjacent thing shipped so far (Sprint 6) was architecture with no
live call behind it. Five endpoints, one flow, reused five times:

```
Controller (AiSummaryController — one line per route)
       │
       ▼
*SummaryService (Contact/Company/Deal/Pipeline/Activity — gathers real CRM data)
       │
       ▼
AiService.generateSummary(templateId, variables, context)
       │
       ├──▶ PromptRegistryService.get(templateId)   → PromptTemplate
       ├──▶ PromptBuilderService.build(template, variables) → AIProviderMessage[]
       ├──▶ ModelRouterService.resolve()             → AIProvider (LocalModelProvider)
       ├──▶ provider.complete({..., responseFormat: 'json_object'})
       └──▶ parseAiSummaryContent(response.content)  → validated {summary, highlights, risks, recommendations}
```

Never bypassed: a `*SummaryService` cannot call a Provider directly, and
`AiService` is the only class that touches `ModelRouterService` — the
same layering [AI Architecture](#ai-architecture) established in
Sprint 6, now with a real caller exercising it.

### Why a local model, not a paid API

The Sprint 7 brief called for OpenAI. Building this without requiring
anyone to hold a paid API key — and without spending real money just to
verify a starter kit works — meant reaching for the provider
abstraction's actual reason to exist: **`LocalModelProvider` (a Sprint 6
stub) became the one real implementation**, talking to a locally-running
[Ollama](https://ollama.com) server running **Qwen3 4B**, a small
open-weight model that runs comfortably on an 8GB-RAM machine with no
GPU. `OpenAiProvider`/`ClaudeProvider`/`GeminiProvider` are untouched
Sprint 6 stubs. Nothing about the abstraction changed to make this
possible — that's the point: `AI_PROVIDER=local` in `.env` is the entire
diff between "no real provider" and "real, working, structured AI
output," and `AI_PROVIDER=openai` plus a real SDK call inside
`OpenAiProvider` would be the entire diff to switch to a hosted model
later.

**Setup** (one-time):

```bash
# 1. Install Ollama: https://ollama.com/download
# 2. Pull the model this repo defaults to
ollama pull qwen3:4b
# 3. Start the server (skip if the installer already runs it as a service)
ollama serve
```

`apps/api/.env` ships with `AI_PROVIDER=local`, `AI_MODEL=qwen3:4b`,
`OLLAMA_BASE_URL=http://localhost:11434` — no further configuration
needed. `GET /ai/health` reports `providerConfigured: true` once Ollama
is reachable (no credential is required for `local` — see
`AiConfigService.isProviderConfigured`).

**Qwen3's "thinking" mode had to be turned off.** Qwen3 is a hybrid
reasoning model — by default it spends its token budget writing a
separate chain-of-thought into a `thinking` field before ever writing
to `content`. Under a bounded `num_predict`, that reliably starved
`content` down to empty (`done_reason: "length"`, `content: ""`) —
verified while building this. `LocalModelProvider` sends `think: false`
on every request (Ollama ≥0.9), which is what actually makes structured
JSON summaries return within a normal timeout, not a performance
nicety. See that file's comment for the exact repro.

**Latency is real.** A 4-billion-parameter model on CPU is not a
frontier hosted model — expect roughly 15–30 seconds per summary on
modest hardware (`AI_TIMEOUT_MS` defaults to 45s to give it room). The
frontend's loading skeleton (below) is sized for this, not a
sub-second response.

### Structured output

Every summary prompt template (`responseFormat: 'json_object'`) asks
for exactly one shape:

```json
{
  "summary": "2-4 sentence executive summary — what happened, current status",
  "highlights": ["short bullet", "short bullet"],
  "risks": ["short bullet"],
  "recommendations": ["short bullet"]
}
```

Ollama's `format: 'json'` mode (set whenever a template's
`responseFormat` is `'json_object'`) constrains the model to emit valid
JSON, but **a model's output is still treated as untrusted input** —
`parseAiSummaryContent` (`apps/api/src/ai/utils/parse-ai-summary.util.ts`)
parses and validates it before anything downstream ever sees it:
`summary` must be a non-empty string or the whole response is rejected
as `invalid_response`; `highlights`/`risks`/`recommendations` are
individually permissive (missing or malformed → `[]`, not a hard
failure — a summary with no risks listed is still useful). Every string
is length-clamped (`summary` ≤1200 chars, each list item ≤240 chars, ≤6
items per list) — "limit summary length" enforced in code, not trusted
to the model's own restraint.

### Prompts

Five templates (`apps/api/src/ai/prompts/templates/`), one per entity,
each asking for the same four sections via a shared instruction block
(`json-summary-instructions.ts` — one canonical wording, not five
copies that can drift): Executive Summary, Highlights, Risks,
Recommendations. `requiredVariables` differs per template — e.g.
`deal-summary` needs `dealName`/`pipelineName`/`stageName`/`status`/
`priority`/`value`/`ownerName`/`recentActivity`; `PromptBuilderService`
throws immediately if a `*SummaryService` forgets one, before any model
call happens.

### Context building

Each `*SummaryService` (`apps/api/src/ai-summary/`) gathers real data
by calling **existing domain Services** — never a Repository directly,
never duplicated query logic:

| Summary  | Reuses                                                                                                                                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Contact  | `ContactsService.findOne`, `DealsService.findAll` (`primaryContactId`, `status: OPEN` — see below), `ActivitiesService.getContactTimeline`                                                                   |
| Company  | `CompaniesService.findOne`/`getContacts`, `DealsService.findAll` (`companyId`), `ActivitiesService.getCompanyTimeline`                                                                                       |
| Deal     | `DealsService.findOne`, `PipelinesService.findOne` (for Pipeline/Stage names — `DealResponseDto` only carries the raw ids), `ActivitiesService.getDealTimeline`                                              |
| Pipeline | `PipelinesService.getBoard` — the exact same Kanban board assembly the frontend renders from, re-grouped into won/lost/open rollups by `formatPipelineBoardForPrompt` rather than issued as separate queries |
| Activity | `ActivitiesService.findOne` for the Activity itself, then whichever of `getContactTimeline`/`getCompanyTimeline`/`getDealTimeline` matches its linked entity, for surrounding context                        |

`DealsService.findAll` gained two filters this sprint —
`companyId`/`primaryContactId` on `QueryDealsDto` — a small, additive
extension (also usable by a future "deals for this company" frontend
filter), not a new bespoke lookup method. Shared formatting helpers
(`apps/api/src/ai-summary/formatting/`) turn Activities/Deals/a
Pipeline board into the compact text blocks every prompt embeds, so
"what a deal line looks like in a prompt" is defined once, not five
times.

### Error handling

**AI failures never crash the CRM** (`docs/04_ARCHITECTURE.md` §10).
`AiService.generateSummary` is the one place this is enforced: any
`AiProviderError` (provider unconfigured, Ollama unreachable, timed
out, rate-limited, returned malformed JSON) — or a stub Provider's
`NotImplementedException`, handled the same way a real outage would be
— is caught, logged (entity type/id, reason, timing — **never the
prompt or response content**, per the sprint's "never log prompts
containing customer data" requirement), and converted into
`{"status": "unavailable", "message": "AI summary unavailable."}`,
returned with an ordinary `200`. A route only ever 404s for "no such
record in your Organization," same as everywhere else in this API — it
never 500s because a local model was slow or down. Verified by
stopping Ollama mid-session: every summary endpoint degraded to
`unavailable` cleanly, logged `reason=unreachable`, no crash.

Retries live in the Provider (`LocalModelProvider`), not in `AiService`
— "retried ... at the layer closest to the failure" per
`docs/04_ARCHITECTURE.md` §10 — up to `AI_RETRY_COUNT` attempts with
exponential backoff, only for transient reasons (`timeout`,
`unreachable`, `rate_limited`); a malformed-JSON or not-configured
failure is never retried, since retrying wouldn't help.

### Security

- **API keys never leave `AiConfigService`.** `LocalModelProvider` needs
  none (Ollama is unauthenticated on localhost by design); the three
  stub providers' keys are read only for the boolean
  `isProviderConfigured` check, never logged, never returned in a DTO.
- **No prompt or response content is ever logged** — `AiService`'s log
  lines carry `templateId`, entity type/id, provider name, outcome, and
  timing only. A Contact's notes, a Deal's description, an Activity's
  body — all of which flow into a prompt — never reach a log line.
- **Every summary endpoint is Organization-scoped** exactly like every
  other `:id` route (`*SummaryService` calls the same `findOne`/
  `assertBelongsToOrganization` methods every controller already relies
  on) — a summary can't be generated for, or leak data from, a record
  outside the caller's Organization.
- **Rate-limited** — `@nestjs/throttler`, 20 requests/minute per IP,
  applied via `@UseGuards(ThrottlerGuard)` on `AiSummaryController`
  only (registered in `AiSummaryModule`'s own `ThrottlerModule.forRoot`,
  not globally — the rest of the API is unaffected). Tight enough to
  stop a runaway frontend loop from hammering a CPU-bound local model,
  generous enough for a human clicking "Regenerate."
- **Summary length is bounded** on the way out (`parseAiSummaryContent`
  — see Structured output above), regardless of what a model returns.

## AI Sales Assistant

Sprint 8. Where Sprint 7 answers "what's the state of this record" (a
passive status digest), this sprint answers "what should I do about
it" — a single actionable suggestion with stated reasoning, or a
ready-to-review email draft. Five endpoints, `apps/api/src/ai-sales/`:

```
Controller (AiSalesController — one line per route)
       │
       ▼
SalesAssistantService (one class, five public methods — see "Why one
       │                service, not five" below)
       ▼
AiService.generateRecommendation(...) / .generateEmailDraft(...)
       │
       ├──▶ PromptRegistryService.get(templateId)
       ├──▶ PromptBuilderService.build(template, variables)
       ├──▶ ModelRouterService.resolve()          → LocalModelProvider
       ├──▶ provider.complete({..., responseFormat: 'json_object'})
       └──▶ parseAiRecommendationContent / parseAiEmailContent
              → validated {title, summary, reasoning, actions}
              → validated {subject, body}
```

Never bypassed: `SalesAssistantService` cannot reach `ModelRouterService`
or any `AIProvider` — the only AI-layer class it knows about is
`AiService`, exactly as `AiSummaryModule`'s services couldn't in Sprint 7.

### Why one service, not five

Sprint 7 has five `*SummaryService` classes because its five endpoints
gather five genuinely different context shapes (a Contact's context
looks nothing like a Pipeline's). Four of this sprint's five endpoints
— Next Best Action, Sales Coaching, Risk Analysis, Follow-up Suggestion
— are the same question asked four different ways about the _same_ Deal
context. `SalesAssistantService.buildDealContext` assembles that context
exactly once per request; `getNextAction`/`getCoaching`/
`getFollowUpSuggestion`/`getRiskAnalysis` are each a two-line wrapper
around it that only differs in which `PromptTemplate` it hands to
`AiService`. Five thin classes here would each just delegate to a
shared free function anyway — one class with five small public methods
is the honest structure for this shape of problem, not a rule applied
uniformly regardless of what the endpoints actually need.

### Extending AiService, not duplicating it

`AiService.generateSummary` (Sprint 7) rendered a template, called the
Provider, and parsed the result — the exact shape `generateRecommendation`
and `generateEmailDraft` need too, with only the _parser_ differing (a
recommendation has `title`/`summary`/`reasoning`/`actions`; an email has
`subject`/`body`). Rather than triplicate that shape, `AiService` now
has one private `generateStructured<T>(templateId, variables, context,
label, parse, unavailableMessage)` helper — `generateSummary` was
rewritten to call it too, with **zero change to its public signature or
behavior** (verified: same `AiSummaryResponse` return type, same log
line prefix, same five Sprint 7 callers untouched). This is an internal
simplification of a file this project already owns end-to-end, not a
refactor of unrelated code.

### Prompts

Five new templates (`apps/api/src/ai/prompts/templates/`):
`deal-next-action`, `deal-coaching`, `deal-risk-analysis`,
`deal-followup`, `contact-followup-email`. The four deal-scoped
templates share one canonical user-prompt body and required-variable
list (`prompts/deal-context-template.ts`) — they differ **only** in
`systemPrompt` (the "lens" applied to the same facts: "recommend the
next action" vs. "coach the rep" vs. "assess the risk" vs. "suggest a
follow-up"), never in what data they're given. Two new shared
instruction blocks (`json-recommendation-instructions.ts`,
`json-email-instructions.ts`) do for these five templates what Sprint
7's `json-summary-instructions.ts` did for its five — one canonical
JSON-contract wording, not five copies that can drift.

Sprint 6's unused `sales-coaching`/`next-best-action` text-format
templates are left in place, superseded in spirit by this sprint's
richer, structured-JSON `deal-coaching`/`deal-next-action` but not
deleted — nothing asked for their removal, and the registry is additive
by design.

### Context building

| Endpoint                                                              | Reuses (via `SalesAssistantService.buildDealContext` / `buildContactEmailContext`)                                                                                                                                                                                                                    |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Next Best Action, Sales Coaching, Risk Analysis, Follow-up Suggestion | `DealsService.findOne`, `PipelinesService.findOne` (for the Stage's name — `DealResponseDto` only carries `stageId`), `ActivitiesService.getDealTimeline` (capped at 5), `ContactsService.findOne` (for the primary Contact's `jobTitle` — `Deal.primaryContact`'s embedded summary doesn't carry it) |
| Draft Follow-up Email                                                 | `ContactsService.findOne`, `DealsService.findAll` (`primaryContactId` filter, capped at 5, any status), `ActivitiesService.getContactTimeline` (capped at 5)                                                                                                                                          |

**"Company summary" / "Contact summary" / "recent AI summary if
available" — a deliberate scope decision, not an oversight.** The
brief's context-building spec named these, but two things make a
literal reading the wrong call here: (1) Sprint 7 established that
summaries are **never persisted** ("Nothing here persists anything yet"
— see AI Summaries §Database above), so there is no stored "recent AI
summary" artifact to fetch — "if available" evaluates to _never_
available in this architecture, today. (2) Triggering a live
`ContactSummaryService`/`CompanySummaryService` call _inside_ this
sprint's context-gathering, just to summarize the summary's input data,
would chain two 15-30s local-model generations into one request and
start to resemble multi-step agent orchestration — exactly what this
sprint's brief explicitly excludes ("Do NOT introduce: ... Agents").
Instead, the same underlying **facts** a Company/Contact summary would
be built from (industry, deal counts, recent activity) are gathered
directly as plain data, the same way Sprint 7's own `*SummaryService`
classes gather them — no nested AI call, no chained latency, no
agent-shaped recursion.

### Frontend

One reusable component, `components/ai/ai-assistant-card.tsx`
(`AiAssistantCard`), generic over the result shape via a `renderResult`
render-prop — the four recommendation endpoints share one content
renderer (`RecommendationContent`: title, summary, Reasoning bullets,
Actions bullets), the email endpoint gets its own
(`EmailDraftContent`: subject, body, a **Copy to clipboard** button —
no send button exists anywhere in this app, per
[`docs/01_PRD.md`](docs/01_PRD.md) FR-8/FR-15, an AI-drafted email is a
draft a human reviews and sends themselves).

**Click-to-generate, not fetch-on-mount — the one deliberate departure
from Sprint 7's `AiSummaryCard` pattern.** `AiSummaryCard` fetches
immediately because at most one appears per page. A Deal's details page
embeds **four** `AiAssistantCard`s at once; auto-firing four concurrent
generations against a single CPU-bound local model (~15-30s each, and
Ollama serializes rather than parallelizes them) would mean up to two
minutes of unrequested background load every time anyone opens a deal,
for content a rep may not even look at. `AiAssistantCard` starts idle
with a **Generate** button; clicking it is what starts the skeleton →
result cycle, and each card's loading state is independent — verified
live: clicking "Next Best Action" shows only that card's skeleton while
the other three stay idle with their own Generate buttons untouched
(see screenshots in Verification below). This is the sprint's own
"Limit context... Performance" instruction applied to _when_ generation
happens, not just how much context goes into it.

Embedded: `/deals/[id]` gets an "AI Sales Assistant" section (a
responsive 2-column grid: Next Best Action, Sales Coaching, Risk
Analysis, Follow-up Suggestion) below the Sprint 7 AI Summary card;
`/contacts/[id]` gets a "Draft Follow-up Email" card below its AI
Summary card.

### API

| Endpoint                                | Does                                                                                    |
| --------------------------------------- | --------------------------------------------------------------------------------------- |
| `GET /ai/sales/deals/:id/next-action`   | Structured recommendation: the single next action to take on a Deal.                    |
| `GET /ai/sales/deals/:id/coaching`      | Structured recommendation: sales coaching — biggest risk to closing, concrete guidance. |
| `GET /ai/sales/deals/:id/follow-up`     | Structured recommendation: how and when to follow up on a Deal.                         |
| `GET /ai/sales/deals/:id/risk-analysis` | Structured recommendation: primary risk factors and mitigations.                        |
| `GET /ai/sales/contacts/:id/email`      | `{subject, body}` — a follow-up email draft for a Contact. Draft only, never sent.      |

All five: valid access token required, Organization-scoped (404 for a
wrong-org or nonexistent id, same as every other `:id` route), rate-limited
(`@nestjs/throttler`, 20 requests/minute/IP, `AiSalesModule`'s own
`ThrottlerModule.forRoot` — a separate limiter from `AiSummaryModule`'s,
scoped to `AiSalesController` only).

```bash
curl http://localhost:4000/ai/sales/deals/$DEAL_ID/next-action -H "Authorization: Bearer $TOKEN"
# {"status":"ok","title":"Follow up on pricing call","summary":"...",
#  "reasoning":["..."],"actions":["..."],"generatedAt":"...","model":"qwen3:4b"}
```

### Error handling & security

Identical strategy to Sprint 7, extended to two more response shapes:
any AI-layer failure (`AiProviderError`, or a stub Provider's
`NotImplementedException`) is caught inside `AiService.generateStructured`
and returned as `{"status": "unavailable", "message": "..."}` with an
ordinary `200` — never a `500`. Verified twice, live: stopping Ollama
mid-session degraded both a recommendation and the email draft cleanly;
separately, a genuine malformed-JSON response from the local model
(observed once under heavy system memory pressure during testing) was
caught by `parseAiRecommendationContent`/`parseAiEmailContent` and
surfaced as the same clean "unavailable" UI with a working Retry button
— exactly the "never trust model responses" validation this sprint
asked for, exercised by a real model mistake, not a simulated one. No
prompt or response content is ever logged (same discipline as Sprint 7);
every context-gathering call is Organization-scoped; output length is
bounded (`title` ≤120 chars, recommendation `summary` ≤800 chars, email
`subject` ≤150 chars, email `body` ≤3000 chars — see
`apps/api/src/ai/utils/text-clamp.util.ts`, shared by all three
`parse-ai-*.util.ts` validators including Sprint 7's).

### Database

**No schema change, same as Sprint 7 and for the same reason** —
recommendations and email drafts are computed fresh per request and
never persisted; there is no "past recommendations" feature to back
with a table.

## RAG Knowledge Base

Sprint 9. Every AI feature before this one worked over structured CRM
records — a Deal, a Contact, a Pipeline — data the app already knew the
exact shape of. This sprint answers questions from **unstructured
uploaded documents** instead: retrieve the most relevant excerpts first,
then generate an answer grounded strictly in them. It's also the first
sprint to persist anything AI-touched at all — Sprints 7–8 deliberately
never store a summary or recommendation (see
[AI Summaries §Database](#ai-summaries)); a Document and its chunks are
real, durable CRM data, closer in kind to a Contact than to a generated
status digest.

```
User query
   │
   ▼
RagController (POST /rag/query — one line)
   │
   ▼
RagAnswerService                       ← the only class touching both of the next two
   │
   ├──▶ RetrievalService.search(query, organizationId, documentIds?)
   │        │
   │        ├──▶ EmbeddingService.embedTexts([query]) ──▶ AiService.embed(...)
   │        │        ──▶ ModelRouterService.resolve() ──▶ LocalModelProvider.embed()
   │        │        ──▶ Ollama /api/embed (all-minilm)          → query vector
   │        │
   │        └──▶ DocumentChunksRepository.findAllEmbeddedForOrganization(...)
   │                 → in-memory cosine similarity, sorted, top-5, ≥0.35 score
   │
   │   0 matches? → deterministic "not found" answer, no model call at all
   │
   ├──▶ formatChunksForPrompt(chunks) → the `{{context}}` prompt variable
   ├──▶ AiService.generateRagAnswer('rag-answer', {query, context}, ...)
   │        ──▶ PromptRegistry → PromptBuilder → ModelRouter → LocalModelProvider
   │        ──▶ parseAiRagAnswerContent → validated {answer, confidence}
   │
   ├──▶ buildSources(chunks) → real DocumentId/title/preview/score — never from the model
   └──▶ DocumentQueryLogsRepository.create(...) → persisted, gives the answer a real queryId
```

Never bypassed: `RagAnswerService` cannot reach `ModelRouterService` or
any `AIProvider` directly — the only AI-layer class it knows about is
`AiService`, the same invariant every AI-touching business service in
this codebase holds since Sprint 7.

### Why the model doesn't output its own sources

The brief's example response shape includes `sources` inside the AI's
own JSON output. This implementation deliberately does **not** ask the
model for that — `rag-answer`'s prompt template only requests
`{answer, confidence}`. Asking an LLM to echo back exact document IDs
and similarity scores is a hallucination risk with no upside: the
retrieval step already _has_ the real `documentId`, real `title`, and
real cosine-similarity `score` for every chunk it selected, computed
deterministically before the model was ever called. `RagAnswerService`
attaches `sources` itself, in code, from that real data. The result
matches the brief's exact `{answer, sources[], confidence}` shape on
the wire — it's just assembled by `RagAnswerService`, never trusted to
the model. This is also why a **zero-match query never calls the model
at all**: if retrieval found nothing, no `sources` can exist, and no
generation could be grounded — the deterministic "I couldn't find any
relevant information" answer is both more honest and skips 15-30
seconds of local inference for a question that can't be answered.

### Chunking

`ChunkingService` (`apps/api/src/rag/chunking.service.ts`) is pure text
→ chunks — no DB, no AI calls, testable in isolation. Two passes:

1. **Pack** — split on blank lines into paragraphs, greedily pack them
   into ~1000-character chunks (a single paragraph larger than that is
   hard-sliced on its own), tracking the most recent Markdown heading
   (`# `/`## `/etc.) as each chunk's `sectionTitle` metadata.
2. **Overlap** — stitch the last ~150 characters of each chunk onto the
   front of the next, so a sentence that landed right on a chunk
   boundary still has surrounding context in at least one retrieved chunk.

`chunkIndex` is preserved (used for ordering and the `(documentId,
chunkIndex)` unique constraint); `metadata` currently carries
`sectionTitle` only — page numbers were deliberately not fabricated
(see "What's not supported" below, no PDF parser exists to produce a
real one).

### Embedding

`EmbeddingService` is a thin, named seam to `AiService.embed()` — not
routed through `PromptRegistry`/`PromptBuilder` (embeddings have no
prompt template, nothing to render). `AiService.embed()` itself isn't
routed through the shared `generateStructured<T>` helper either
(introduced in Sprint 8) for the same reason: that helper's whole job is
"render a template, call `complete()`, parse JSON," none of which
applies to a text-in/vectors-out call. What _is_ shared: the same
`status: 'ok' | 'unavailable'` graceful-degradation contract, the same
`describeFailure` reason vocabulary, and the same "never log the actual
content" discipline (`AiService.embed` logs a chunk **count**, never
chunk text).

`LocalModelProvider.embed()` calls Ollama's `/api/embed` (not the older
`/api/embeddings`) — verified against a live server before wiring it in:
it accepts a **batch** (`input: string[]`) in one HTTP request and
returns one 384-dimension vector per input, in order. This is what lets
`DocumentIngestionService` embed every chunk of a document in a single
round trip instead of one Ollama call per chunk — meaningfully faster
for anything beyond a one-chunk document. Retries live in
`LocalModelProvider` (shared `withRetry` helper, also now used by
`complete()`), same "closest to the failure" placement as everywhere else.

**Model:** `all-minilm` (45MB via Ollama) — chosen the same way
`qwen3:4b` was in Sprint 7: it runs comfortably on an 8GB-RAM machine.
`AI_EMBEDDING_MODEL` (reserved, unused, since Sprint 6) is now the real
config knob — default changed from a placeholder OpenAI model name to
`all-minilm` in this sprint.

```bash
# One-time setup, alongside the qwen3:4b pull from Sprint 7
ollama pull all-minilm
```

### Retrieval — and why not pgvector

`RetrievalService` embeds the query once, then scores **every**
candidate chunk for the Organization via in-memory cosine similarity,
sorts, and returns the top 5 above a 0.35 similarity floor. Chunks are
fetched with `DocumentChunk.organizationId` (denormalized directly onto
the chunk — see schema.prisma's comment — same direct-scoped-lookup
pattern `PipelineStage` used in Sprint 5) so the scan is tenant-isolated
without a join.

**Why not pgvector**, given the brief explicitly allowed either choice:
this project's `docker-compose.yml` runs plain `postgres:16-alpine`
(Sprint 0). Adopting pgvector would mean swapping the base Postgres
image for every existing contributor, adding `CREATE EXTENSION vector`
to a migration, and writing raw-SQL `$queryRaw` calls for the `<=>`
operator (Prisma has no first-class pgvector support — it would need an
`Unsupported("vector(384)")` column type and hand-written SQL for every
similarity query). That's real, permanent infrastructure weight for a
starter kit whose explicit goals are simplicity and forkability. At the
scale a **per-Organization** knowledge base actually reaches — tens to
low hundreds of documents, each a few hundred chunks at most — scoring
every candidate in JavaScript is sub-millisecond and负担-free; the
15-30 second local-model generation call that follows dwarfs it
completely. **The honest trade-off:** this doesn't scale to a
shared-across-organizations or many-thousands-of-chunks corpus. If a
fork's usage pattern gets there, the natural upgrade path is exactly
what was avoided here — add the pgvector extension, replace
`DocumentChunk.embedding Float[]` with a real `vector` column, and
replace `RetrievalService`'s in-memory scan with a `$queryRaw`
`ORDER BY embedding <=> $1 LIMIT 5` — nothing about `AiService`,
`RagAnswerService`, or any prompt template would need to change, since
retrieval is already isolated behind `RetrievalService`'s interface.

### Structured output

`rag-answer`'s prompt template asks for exactly:

```json
{
  "answer": "string, 1-5 sentences, grounded only in the given context",
  "confidence": "high | medium | low"
}
```

`parseAiRagAnswerContent` is strict on `answer` (missing/empty →
`invalid_response`, same "never trust model responses" policy as every
other `parse-ai-*` validator) and permissive on `confidence` (an
invalid/missing value defaults to `'low'` rather than rejecting an
otherwise-good answer — the safe direction to default a confidence
score, not a shortcut). `RagAnswerService` then attaches `sources`
(never from the model — see above) to produce the final response the
frontend sees:

```json
{
  "status": "ok",
  "answer": "Full-time employees accrue 15 days of paid vacation per year.",
  "sources": [
    {
      "documentId": "...",
      "title": "HR Policies",
      "chunkPreview": "...",
      "score": 0.812
    }
  ],
  "confidence": "high",
  "queryId": "…",
  "generatedAt": "…",
  "model": "qwen3:4b"
}
```

### API

| Endpoint                      | Does                                                                                                                         |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `POST /documents/upload`      | Upload a `.txt`/`.md` file (multipart). Validated, chunked, embedded, and indexed synchronously before the response returns. |
| `GET /documents`              | Paginated list, searchable by title/file name, filterable by status.                                                         |
| `GET /documents/:id`          | Full document, including extracted `content`.                                                                                |
| `GET /documents/:id/chunks`   | Paginated chunk list — never includes raw `embedding` vectors.                                                               |
| `DELETE /documents/:id`       | Soft-deletes the Document, hard-deletes its chunks.                                                                          |
| `POST /documents/:id/reindex` | Re-chunks and re-embeds from the already-stored `content` — no re-upload needed.                                             |
| `POST /rag/query`             | `{query, documentIds?}` → a grounded, structured answer (see above).                                                         |
| `GET /rag/sources/:queryId`   | Re-fetches a past query's exact sources from its persisted `DocumentQueryLog`.                                               |

All eight: valid access token required, Organization-scoped, rate-limited
(`@nestjs/throttler`, 20 requests/minute/IP, `RagModule`'s own
`ThrottlerModule.forRoot` — a third, separate limiter from
`ai-summary`'s and `ai-sales`'s).

```bash
curl -X POST http://localhost:4000/documents/upload \
  -H "Authorization: Bearer $TOKEN" -F "file=@policy.md"

curl -X POST http://localhost:4000/rag/query \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"query":"How many vacation days do full-time employees get?"}'
```

### Re-indexing

`POST /documents/:id/reindex` calls the exact same
`DocumentIngestionService.ingest()` that `upload` does — wipe existing
chunks, re-chunk `content`, re-embed, re-persist. Nothing about the
original file needs to be kept for this to work, because the full
extracted text already lives on `Document.content` (see "Why
synchronous ingestion" below); reindexing exists for the case where the
_rules_ for turning that text into chunks/vectors change (a different
`AI_EMBEDDING_MODEL`, a future chunking-strategy tweak) without the
underlying document having changed at all.

### Why synchronous ingestion

No background job runs this sprint (deliberately excluded). Upload and
reindex both do chunk → embed → persist **inside the HTTP request**,
which is why `DocumentsService` caps uploads at 2MB / 200,000 extracted
characters — small enough that even a worst-case document's embedding
batch finishes in well under a request timeout on modest hardware.
`Document.status` (`PENDING → PROCESSING → READY`/`FAILED`) still
exists and is meaningful even though nothing here is actually
asynchronous relative to the caller — it's what a future background-job
version of this same flow would set at each stage, and what the
frontend already reads today.

### What's not supported

Text formats only — `.txt`, `.md`, `.markdown`. No PDF or DOCX parser
exists in this codebase, and pulling one in just for this sprint would
trade "keep it simple and stable" for a new, failure-prone dependency.
This is a deliberate, documented scope cut, not an oversight — the
natural extension point is `DocumentsService.decodeText`, where a
PDF/DOCX buffer would be run through an extraction library before
chunking begins; nothing else in the pipeline (chunking, embedding,
retrieval, generation) would need to change.

### Security

- **Every document, chunk, and query log is Organization-scoped** —
  `DocumentChunk.organizationId` is denormalized directly onto the
  chunk specifically so retrieval never needs a join to stay
  tenant-isolated (see "Retrieval" above); every repository method
  takes `organizationId` explicitly, same rule as every table in this
  codebase since Sprint 2.
- **`organizationId` never comes from the client** — every route reads
  it from `@CurrentUser()` (the verified access token), never a request
  body or query param, same as every other endpoint in this app.
- **Raw embeddings never cross the API boundary.** `DocumentChunkResponseDto`
  has no `embedding` field; nothing in `apps/web` ever requests or
  stores a vector.
- **No document content is ever logged.** `AiService.embed`/
  `generateRagAnswer` log entity id, chunk/query counts, and outcome
  only — never chunk text, never the question asked, never the answer.
- **Rate-limited** — see API section above.
- **Safe file handling** — `multer`'s `memoryStorage()`, never
  `diskStorage()` (nothing is ever written to disk, so there's nothing
  a missing cleanup job could leave behind); extension allowlist
  checked server-side (never the client-supplied MIME type, which is
  trivially spoofable); decoded text validated as real UTF-8 (a high
  ratio of replacement characters is rejected) before it's stored or
  chunked.
- **Known, accepted limitation: prompt injection via document content.**
  A malicious `.txt`/`.md` upload could contain text instructing the
  model to ignore its system prompt. `rag-answer`'s system prompt
  constrains the model to the given context and forbids inventing
  facts, but does not attempt to sanitize adversarial instructions
  _within_ that context — the same limitation any RAG system has until
  a dedicated defense (input classification, output verification) is
  added. Documented here rather than silently left unaddressed.

### Performance

- **Chunk count and size are bounded** — ~1000 chars/chunk (see
  Chunking above), and upload size is capped at 200,000 extracted
  characters, which indirectly caps chunk count per document.
- **Retrieval returns only the top 5 chunks** above a similarity floor
  — bounds both the prompt size handed to the model and the amount of
  irrelevant context it has to reason past.
- **Zero-match queries skip the model entirely** (see "Why the model
  doesn't output its own sources" above) — the cheapest possible
  answer to "nothing relevant exists" is not calling a 4B-parameter
  model to say so.
- **Embeddings are batched** — one Ollama call ingests every chunk of a
  document, not one call per chunk (see Embedding above).
- **Chunk content is truncated when stuffed into a prompt**
  (`format-rag-context.util.ts`, 800 chars/chunk) independently of how
  large a stored chunk actually is, keeping total prompt size
  predictable regardless of `ChunkingService`'s own limits.

## Frontend pages

All under `apps/web/app/`, all requiring a logged-in session except
`/login` and `/register`:

| Route                   | Purpose                                                                                                                                                                                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/login`, `/register`   | Minimal auth bridge — not one of Sprint 2's explicitly listed pages, but a hard prerequisite for the Contacts pages to be reachable at all (see the Sprint 2 implementation report for why).                                                          |
| `/contacts`             | List — search box, status/source filters, sortable column headers, pagination, linked Company column.                                                                                                                                                 |
| `/contacts/new`         | Create contact form. Supports `?companyId=` to pre-select a Company (used by the "Add contact" quick action on a Company's detail page).                                                                                                              |
| `/contacts/[id]`        | View a single contact, including its linked Company (if any) — now also embeds AI Summary (Sprint 7) and a "Draft Follow-up Email" AI Assistant card (Sprint 8).                                                                                      |
| `/contacts/[id]/edit`   | Edit form, pre-filled.                                                                                                                                                                                                                                |
| `/companies`            | List — search box, industry filter, sortable column headers (name/employee count/created), pagination.                                                                                                                                                |
| `/companies/new`        | Create company form, fields grouped into Company / Contact & web presence / Address / Description & notes sections.                                                                                                                                   |
| `/companies/[id]`       | View a company's details plus its related Contacts and contact count, with quick actions (e.g. "Add contact" pre-fills that Contact's Company) — now also embeds a "Timeline" section (see below).                                                    |
| `/companies/[id]/edit`  | Edit form, pre-filled.                                                                                                                                                                                                                                |
| `/activities`           | The global Activities Feed — date-grouped timeline cards, a standing "Pinned" shelf, and a Timeline Filters bar (type, user, date range, pinned, search).                                                                                             |
| `/activities/new`       | Log-activity form. Supports `?contactId=`/`?companyId=` to pre-select (used by the "Log activity" quick action on Contact/Company detail pages).                                                                                                      |
| `/activities/[id]`      | Activity details — full Markdown-rendered content, pin/unpin, linked Contact/Company/Deal, mentions.                                                                                                                                                  |
| `/activities/[id]/edit` | Edit form, pre-filled.                                                                                                                                                                                                                                |
| `/deals`                | The **Kanban board** — the primary Deals surface, not a CRUD table. Pipeline switcher, search/owner/priority filters, drag-and-drop cards, collapsible columns, per-stage deal counts and totals, polished loading/empty/error states.                |
| `/deals/new`            | Create deal form. Supports `?pipelineId=`/`?stageId=` (the Kanban column's "+" quick action) and `?companyId=`/`?primaryContactId=` to pre-select.                                                                                                    |
| `/deals/[id]`           | Deal details — an inline Stage-move `Select` (moves the Deal the same way dragging its card would), all fields, an embedded Timeline (see below), AI Summary (Sprint 7), and an "AI Sales Assistant" section with four AI Assistant cards (Sprint 8). |
| `/deals/[id]/edit`      | Edit form, pre-filled. Does **not** show Pipeline/Stage fields — see `DealForm`'s `mode` prop and the README's Deals §Stage transitions.                                                                                                              |
| `/pipelines`            | Pipeline Manager — create, archive/unarchive, delete, and jump to a Pipeline's board or settings.                                                                                                                                                     |
| `/pipelines/new`        | Create pipeline form (name + description only — Stages are auto-seeded).                                                                                                                                                                              |
| `/pipelines/[id]`       | Pipeline Settings — rename/archive the Pipeline; add, rename, delete, and reorder (↑/↓ buttons) its Stages.                                                                                                                                           |
| `/settings`             | AI Status only (Sprint 6) — read-only display of the configured provider, model, streaming flag, and whether a credential is present for it (`GET /ai/health`). No AI feature, no chatbot, no playground — just the config the future ones will read. |
| `/knowledge-base`       | Document list (search, status filter, upload button/hidden file input) with an `AiRagPanel` query section at the top and Reindex/Delete actions per row (Sprint 9).                                                                                   |
| `/knowledge-base/[id]`  | Document details — status/chunk-count badges, Reindex/Delete, full extracted content (via `MarkdownContent`), and the raw chunk list with per-chunk section-title metadata (Sprint 9).                                                                |

`/contacts/[id]`, `/companies/[id]`, and (Sprint 5) `/deals/[id]` each
embed a **Timeline section**
(`components/activities/entity-timeline.tsx`) — a date-grouped feed
scoped to that one record via `GET /contacts/:id/timeline`/
`GET /companies/:id/timeline`/`GET /deals/:id/timeline`, with its own
"Load more" and a "Log activity" quick action pre-scoped to that record.
This is the concrete frontend consumer of the three Timeline endpoints —
without it, they'd be endpoints with no UI.

(Sprint 7) `/contacts/[id]`, `/companies/[id]`, `/deals/[id]`,
`/pipelines/[id]`, and `/activities/[id]` each also embed an **AI
Summary card** (`components/ai/ai-summary-card.tsx`) — one generic
component, parameterized by which `GET /ai/summaries/*` function to
call, so all five pages share the same loading/error/success UI rather
than five near-identical copies. See "Design choices" below.

(Sprint 9) `/companies/[id]` also embeds a compact
**`AiRagPanel`** (`components/rag/ai-rag-panel.tsx`) right below its
AI Summary card — the same reusable component that powers the
full-width query panel on `/knowledge-base`, just rendered with
`compact` set.

**Design choices worth calling out (Activities, Sprint 4):**

- **Cards, not a table** — the sprint's explicit "avoid CRUD tables, use
  rich timeline cards" requirement. `components/activities/activity-card.tsx`
  pairs a type icon (differentiated by glyph, not color — deliberately no
  rainbow color-coding, to stay consistent with the rest of the app's
  restrained, single-accent palette) with title, Markdown content,
  creator, relative timestamp, and linked-entity chips.
- **Markdown via `react-markdown`**, not `dangerouslySetInnerHTML` — it
  renders to real React elements, so arbitrary user-authored note content
  is safe against injection by construction, no separate sanitization
  step needed. Long content clamps behind a "Show more" toggle (the
  sprint's "support expandable long notes" requirement).
- **Mentions as toggleable chips, not a multi-select dropdown** — the
  app's `Select` primitive (see Sprint 3's `items`-prop discovery) is
  single-value only; at the scale of one Organization's member list, a
  chip row is both simpler to build and easier to scan than a multi-select
  combobox.
- **Native `<input type="date">` for the date-range filter** — no new
  date-picker dependency pulled in for two fields.

**Design choices worth calling out (Kanban board, Sprint 5):**

- **`@dnd-kit/core`**, not the native HTML5 drag-and-drop API — accessible
  (keyboard-operable), actively maintained, and the de facto standard for
  React Kanban boards. `components/deals/kanban-board.tsx` owns the
  `DndContext`; `kanban-column.tsx` is the drop target per Stage
  (`useDroppable`); `deal-card.tsx` is the draggable per Deal
  (`useDraggable`).
- **`PointerSensor` with `activationConstraint: { distance: 8 }`** — a
  drag only starts once the pointer has moved 8px, so a plain click on a
  card's `Link` still navigates normally with no `stopPropagation`
  special-casing. Without this, every click would be swallowed as a
  zero-distance "drag."
- **Optimistic UI** — dropping a card moves it in local state immediately
  (including re-deriving `status` from the destination Stage's
  `isWon`/`isLost`, mirroring `DealsService.deriveStatusFields`) and
  calls `PATCH /deals/:id/move` in the background; a failed request
  reverts to the pre-drop snapshot and surfaces an inline error — see
  Interview Questions below.
- **No intra-column reordering** — dragging moves a Deal _between_ Stages
  only; cards within a Stage sort by a fixed key (`createdAt desc`, via
  the board query). Precise manual ordering within a column was scoped
  out to keep this already-large sprint's frontend focused on its
  flagship interaction (cross-stage movement) — see `deals.repository.ts`.
- **One accent color reserved for Won/Lost** — column headers get a
  subtle emerald/red bottom border when `isWon`/`isLost`, and
  `DealPriorityBadge` reaches for amber (`HIGH`) and the app's existing
  `destructive` variant (`URGENT`) — the one deliberate departure from
  the app's single-accent neutral palette, because deal priority and
  outcome genuinely need to catch the eye on a dense board, unlike
  Activity types in Sprint 4.
- **Stage reordering uses ↑/↓ buttons, not drag-and-drop** — see the
  Pipelines §Stage reordering note above for why.

**Design choices worth calling out (Settings, Sprint 6):**

- **Read-only, not a config form** — the AI layer is configured via
  environment variables only (see [AI Architecture](#ai-architecture)),
  so there's nothing for `/settings` to let a user edit yet. It exists to
  show, honestly, what a future AI feature would use — not to imply
  in-app configuration that doesn't exist. A future Developer Mode could
  add per-Organization overrides on top of the same `GET /ai/health`
  shape without this page changing structurally.
- **"Connection status" is a config check, not a live probe** — it
  reflects whether a credential is present for the active provider
  (`AiConfigService.isProviderConfigured`), not a real network call to
  that vendor. The page says so explicitly rather than implying a
  handshake that doesn't happen, per the sprint brief's "(mock)" label.

**Design choices worth calling out (AI Summary card, Sprint 7):**

- **One generic component, not five** — `AiSummaryCard` takes a
  `fetchSummary` function prop rather than being copy-pasted per entity
  type; Contact/Company/Deal/Pipeline/Activity detail pages each pass a
  different `lib/api-client.ts` function into the same component. A bug
  fix or restyle happens once.
- **Fetches on mount**, matching `EntityTimeline`'s established pattern
  (Sprint 4) — the user doesn't click a button to see the card start
  loading, matching the sprint's "use loading states, use skeletons"
  instruction.
- **The skeleton is shaped like the content it's replacing** (three
  wide bars for the summary paragraph, narrower blocks per list
  section) rather than a generic spinner — expected to be on screen for
  15–30 seconds (a local CPU-bound model is not instant), so it needs to
  read as "working," not "stuck."
- **Success and "unavailable" are rendered by the same component, never
  a thrown error the page has to catch** — `AiSummaryCard` treats a
  network/auth failure and an `AiSummaryResponse` with
  `status: 'unavailable'` identically: same message, same Retry button.
  The user never sees a raw error state, matching the sprint's "never
  crash, show retry" requirement. Verified live by stopping the local
  Ollama server mid-session — every card degraded to "AI summary
  unavailable." with a working Retry button, no console crash.
- **Regenerate reuses Retry's code path** — the header's refresh icon
  and the unavailable-state's "Retry" button both just call the same
  `load()` function; there's no separate "regenerate" vs. "retry"
  concept to keep in sync.

**Design choices worth calling out (AI Assistant card, Sprint 8):**

- **Click-to-generate, not fetch-on-mount** — the one deliberate
  departure from `AiSummaryCard`'s pattern; see AI Sales Assistant
  §Frontend above for the full reasoning (four cards on one page,
  auto-firing all four would mean up to two minutes of unrequested
  local-model load per page view).
- **Generic over the result shape via a `renderResult` render-prop**,
  not just over which entity/id it's fetching for (`AiSummaryCard` only
  needed the latter, since all five Sprint 7 summaries share one
  shape). `AiAssistantCard<T>` is reused for both the recommendation
  shape (`RecommendationContent`) and the email shape
  (`EmailDraftContent`) — two different renderers, one card chrome
  (header, icon, idle/loading/error/success states).
- **Independent per-card state** — each `AiAssistantCard` instance owns
  its own `idle | loading` state and result; clicking "Generate" on one
  of the four Deal-page cards never affects the other three. Verified
  live via screenshot: after clicking "Next Best Action," only that
  card shows its skeleton while Sales Coaching/Risk Analysis/Follow-up
  Suggestion remain idle with their own untouched Generate buttons.
- **Copy, never send** — `EmailDraftContent`'s only action is "Copy to
  clipboard." There is no send button, and no email-sending capability
  anywhere in this codebase to wire one to — per
  [`docs/01_PRD.md`](docs/01_PRD.md) FR-8/FR-15, an AI-drafted email is
  reviewed and sent by a human, not the system.

**Design choices worth calling out (RAG frontend, Sprint 9):**

- **Click-to-ask, not fetch-on-mount** — same reasoning as
  `AiAssistantCard` (Sprint 8): a query always costs a real embedding
  call plus, usually, a full local generation, so `AiRagPanel` never
  fires on page load, only on explicit submit.
- **One component, two contexts** — `AiRagPanel` takes an optional
  `documentIds?` (currently unused by the Knowledge Base page's
  org-wide search, reserved for a future document-scoped "ask this
  document" mode without a new component) and a `compact?` boolean
  (used on the Company page embed, mainly trims the success-state
  layout so it doesn't dominate an already busy detail page).
- **Sources render as cards with a similarity score, not a plain
  citation list** — each source shows the document title, a truncated
  content preview, and its score, so a user can judge for themselves
  whether the retrieved passage actually justifies the answer, rather
  than trusting the confidence label alone.
- **Upload via a hidden native `<input type="file">`**, not a
  drag-and-drop dropzone library — the sprint's file set is small
  (`.txt`/`.md`) and a styled "Upload document" button triggering a
  hidden input covers it without a new dependency.

The access token is held in memory only (React context), never
`localStorage` — see `apps/web/lib/auth-context.tsx`. Built with shadcn/ui
components (Table, Select, Card, Badge) on Tailwind CSS — polished but
performance-conscious, no unnecessary animation.

## Project structure

```
agentcrm/
├── apps/
│   ├── web/            Next.js frontend
│   │   ├── app/          login/, register/, contacts/ (+ new, [id], [id]/edit),
│   │   │                   companies/ (+ new, [id], [id]/edit),
│   │   │                   activities/ (+ new, [id], [id]/edit),
│   │   │                   deals/ (+ new, [id], [id]/edit),
│   │   │                   pipelines/ (+ new, [id]), settings/ (AI Status — Sprint 6),
│   │   │                   knowledge-base/ (+ [id] — Sprint 9)
│   │   ├── components/    app-shell.tsx, data-table.tsx, pagination-controls.tsx,
│   │   │                    contacts/contact-form.tsx, companies/company-form.tsx,
│   │   │                    activities/ (activity-card, activity-form, activity-icon,
│   │   │                      timeline-list, timeline-filters, entity-timeline,
│   │   │                      markdown-content),
│   │   │                    deals/ (kanban-board, kanban-column, deal-card, deal-form,
│   │   │                      deal-priority-badge),
│   │   │                    pipelines/ (pipeline-form),
│   │   │                    ai/ (ai-summary-card.tsx — Sprint 7;
│   │   │                      ai-assistant-card.tsx, recommendation-content.tsx,
│   │   │                      email-draft-content.tsx — Sprint 8),
│   │   │                    rag/ (ai-rag-panel.tsx — Sprint 9), ui/
│   │   └── lib/            api-client.ts, auth-context.tsx, format.ts (relative-time/
│   │                         date-grouping/currency-formatting helpers)
│   └── api/             NestJS backend
│       └── src/
│           ├── auth/          Register/login/refresh/logout/me, guards, JWT strategy
│           ├── users/          User entity, password hashing/verification
│           ├── organizations/    Organization, Membership, Role/Permission (seeded);
│           │                       gained its first controller in Sprint 4
│           │                       (GET /organizations/members)
│           ├── contacts/          Contact CRUD, pagination/search/filter/sort, Tags
│           ├── companies/          Company CRUD, pagination/search/filter/sort, CompanyTags
│           ├── pipelines/           Pipeline + PipelineStage CRUD, StagesController,
│           │                          Kanban board assembly
│           ├── deals/                Deal CRUD, /move, DealTags — Sprint 5
│           ├── activities/            Activity CRUD, pin/unpin, TimelineController
│           │                            (now serves Contact/Company/Deal timelines),
│           │                            pagination/search/filter/sort
│           ├── ai/                     AI Foundation (Sprint 6) + generation (Sprints
│           │                            7-8). config/ (AiConfigService), providers/
│           │                            (OpenAI/Claude/Gemini stubs; LocalModelProvider
│           │                            real — talks to Ollama), model-router/, errors/
│           │                            (AiProviderError), utils/ (text-clamp +
│           │                            parseAiSummaryContent/parseAiRecommendationContent/
│           │                            parseAiEmailContent), prompts/ (registry +
│           │                            builder + 12 templates, 10 structured-JSON;
│           │                            deal-context-template.ts — shared block reused
│           │                            by 4 Sprint 8 templates), tools/ (registry + 8
│           │                            declarative definitions, still unexecuted),
│           │                            interfaces/, dto/, GET /ai/health,
│           │                            AiService.generateSummary/generateRecommendation/
│           │                            generateEmailDraft (share one private
│           │                            generateStructured<T> helper)
│           ├── ai-summary/              AI Summaries — Sprint 7. ContactSummaryService/
│           │                            CompanySummaryService/DealSummaryService/
│           │                            PipelineSummaryService/ActivitySummaryService
│           │                            (context assembly only — no generation logic),
│           │                            formatting/ (shared prompt-text helpers),
│           │                            AiSummaryController (5 routes, rate-limited)
│           ├── ai-sales/                AI Sales Assistant — Sprint 8. One
│           │                            SalesAssistantService (5 methods — see README
│           │                            §"Why one service, not five"), formatting/
│           │                            (re-exports ai-summary's + 2 new deal-context
│           │                            helpers), AiSalesController (5 routes, its own
│           │                            rate limiter)
│           ├── rag/                     RAG Knowledge Base — Sprint 9. repositories/
│           │                            (Documents, DocumentChunks, DocumentQueryLogs),
│           │                            chunking.service.ts, embedding.service.ts,
│           │                            document-ingestion.service.ts, documents.service.ts,
│           │                            retrieval.service.ts (in-memory cosine similarity),
│           │                            rag-answer.service.ts, formatting/ (prompt-context
│           │                            builder), DocumentsController (6 routes),
│           │                            RagController (2 routes), its own rate limiter
│           ├── prisma/            PrismaService/PrismaModule
│           ├── health/             GET /health (public)
│           └── config/              Environment validation (incl. AI_*/OLLAMA_BASE_URL)
├── packages/
│   ├── config/          Shared ESLint preset for plain TS packages
│   ├── types/            Shared TypeScript types (Contact, Company, Deal, Pipeline,
│   │                       PipelineStage, Activity, OrganizationMember, AiHealthResponse
│   │                       (Sprint 6), AiSummaryResponse (Sprint 7),
│   │                       AiRecommendationResponse/AiEmailDraftResponse (Sprint 8),
│   │                       Document/DocumentSummary/AiRagAnswerResponse (Sprint 9),
│   │                       pagination, etc.) — has a real build step; see note below
│   └── ui/                Placeholder for a shared component library
├── prisma/
│   ├── schema.prisma       Organization, User, Membership, Role, Permission,
│   │                        RolePermission, RefreshToken, Contact, Tag, ContactTag,
│   │                        Company, CompanyTag, CompanyTagAssignment, Activity,
│   │                        ActivityAttachment, ActivityMention, Pipeline,
│   │                        PipelineStage, Deal, DealTag, DealTagAssignment,
│   │                        Document, DocumentChunk, DocumentQueryLog
│   ├── seed.ts               Seeds OWNER/ADMIN/MEMBER roles + base permissions
│   └── migrations/
├── docker/
│   └── postgres/init/       Runs once against an empty Postgres data dir
├── docker-compose.yml         Postgres only for now (see file for why)
└── docs/                        Product, architecture, and engineering docs
```

Full rationale for this layout: [`docs/PRODUCT_STRUCTURE.md`](docs/PRODUCT_STRUCTURE.md).

> **Note on `packages/types`:** it has a real `tsc` build (`dist/`), not
> just TypeScript source, because `apps/api`'s compiled runtime output
> does a plain Node `require()` at startup and can't transpile `.ts` on
> the fly the way Next.js's bundler can for `apps/web`. `pnpm install`'s
> `postinstall` hook builds it automatically; if you ever see `Cannot
find module '@agentcrm/types'` after pulling schema changes, run
> `pnpm --filter @agentcrm/types build`.

## Common commands

Run from the repo root:

| Command                                             | Does                                                           |
| --------------------------------------------------- | -------------------------------------------------------------- |
| `pnpm dev:web` / `pnpm dev:api`                     | Run one app in watch mode                                      |
| `pnpm build`                                        | Build every app and package (in dependency order)              |
| `pnpm lint`                                         | Lint every app and package                                     |
| `pnpm typecheck`                                    | Type-check every app and package                               |
| `pnpm format`                                       | Format the whole repo with Prettier                            |
| `pnpm db:migrate`                                   | Create/apply a Prisma migration                                |
| `pnpm db:seed`                                      | Seed system Roles/Permissions (required after a fresh migrate) |
| `pnpm db:generate`                                  | Regenerate the Prisma Client after a schema change             |
| `pnpm db:studio`                                    | Open Prisma Studio                                             |
| `pnpm --filter @agentcrm/api run generate:jwt-keys` | Print a fresh RS256 key pair for `apps/api/.env`               |

## Code quality

- **ESLint + Prettier** run per-app (Next.js and NestJS each keep their
  own framework-appropriate ESLint config) with one shared root
  [`.prettierrc`](.prettierrc) so formatting rules are defined once.
- **Husky + lint-staged** run ESLint and Prettier automatically on staged
  files before every commit ([`.husky/pre-commit`](.husky/pre-commit)).
- **CI** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs
  install → lint → typecheck on every push and pull request against `main`.
- No automated tests yet (explicitly out of scope through Sprint 9) — the
  layered architecture (Controller → Service → Repository, everything
  injected) is structured so unit tests can mock each layer's
  dependencies when they're added.

## Documentation

Start with [`docs/01_PRD.md`](docs/01_PRD.md) (product), then
[`docs/02_DATABASE.md`](docs/02_DATABASE.md) (data model),
[`docs/04_ARCHITECTURE.md`](docs/04_ARCHITECTURE.md) (system architecture),
[`docs/AUTHENTICATION.md`](docs/AUTHENTICATION.md) (auth design), and
[`docs/PRODUCT_STRUCTURE.md`](docs/PRODUCT_STRUCTURE.md) (this folder
layout, explained). The numbered files in `docs/` are meant to be read in
order for a new contributor.
