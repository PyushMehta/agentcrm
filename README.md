# AgentCRM

An AI-native CRM Starter Kit with LLM orchestration, RAG, and AI tools.

> **Status:** Sprint 18 — Duplicate Detection & Merge. Multi-tenant auth
> (Sprint 1), Contacts CRUD (Sprint 2), Companies CRUD (Sprint 3),
> Activities & Timeline (Sprint 4), a full sales pipeline with Kanban
> board (Sprint 5), the AI provider/prompt/tool architecture (Sprint 6),
> structured AI Summaries (Sprint 7), AI-assisted sales recommendations
> (Sprint 8), a real, persistent RAG knowledge base (Sprint 9),
> automation Workflows (Sprint 10), a multi-turn AI Chat Assistant
> (Sprint 11), an AI Agent that can call **one** registered CRM tool per
> message (Sprint 12), a real SMTP+IMAP mailbox integration (Sprint 13),
> an in-app notification system reacting to 16 events across every
> module (Sprint 14), lead scoring and conversion tracking with no new
> Leads table (Sprint 15), transactional CSV/JSON import with reusable
> field mappings plus CSV/JSON export (Sprint 16), Organization-defined
> custom fields on Contacts, Companies, and Deals (Sprint 17), and now
> AI-assisted duplicate detection and safe, transactional merging.
> Two Contacts/Companies/Deals are scored 0-100 by a real AI call, with
> an always-available, conservative rule-based fallback (exact email/
> phone match, Levenshtein name similarity) that doubles as the
> pre-filter keeping AI-scoring cost bounded on a scan. A merge runs
> inside one database transaction — every Activity/Deal/Email/
> Notification reference is reassigned, the source record is
> soft-deleted, and the whole outcome is permanently logged to
> `MergeHistory`; there is no undo, by design. **Still no agent memory,
> multi-tool planning, background jobs, WebSockets, real streaming,
> AI-generated email replies, custom-field search/filter, Custom
> Objects, or duplicate detection for anything beyond Contacts/
> Companies/Deals** — see
> [Duplicate Detection & Merge](#duplicate-detection--merge) below and
> [`docs/`](docs/) for product and architecture documentation, starting
> with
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

| File                  | Loaded by                            | Contains                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.env` (root)         | `docker-compose.yml`, the Prisma CLI | Postgres credentials, `DATABASE_URL`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `apps/api/.env`       | NestJS (`ConfigModule`)              | `DATABASE_URL`, `PORT`, `WEB_ORIGIN`, `NODE_ENV`, `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL_DAYS`, `BCRYPT_SALT_ROUNDS`, and (Sprint 6/7) `AI_PROVIDER` (defaults to `local`), `AI_MODEL`, `AI_TEMPERATURE`, `AI_MAX_TOKENS`, `AI_TIMEOUT_MS`, `AI_RETRY_COUNT`, `AI_STREAMING_ENABLED`, `AI_EMBEDDING_MODEL`, `OLLAMA_BASE_URL`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`; (Sprint 13) `EMAIL_ENCRYPTION_KEY` — required, 64 hex characters, encrypts SMTP/IMAP passwords at rest |
| `apps/web/.env.local` | Next.js                              | `NEXT_PUBLIC_API_URL`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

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

## Automation Workflows

Sprint 10. Every prior sprint's AI feature is **pull-based** — a user
opens a page and clicks "Generate." This sprint adds the first
**push-based** behavior: a Workflow reacts to a CRM event the instant it
happens, with no user in the loop. "When a Deal enters Won → log an
Activity." "When a Contact is created → draft a follow-up email." Built
entirely from plain forms (Event → Condition → Actions), no rule-tree
builder, no drag-and-drop — exactly what the sprint brief asks for.

### Execution pipeline

```
Business Service (DealsService/ContactsService/CompaniesService)
   │  after a successful create/update/move
   ▼
EventEmitter2.emitAsync('DEAL_STAGE_CHANGED', payload)   ← awaited
   │
   ▼
WorkflowsService.handleEvent()          ← an @OnEvent listener, not a
   │                                       method any Service calls directly
   ├─▶ WorkflowsRepository.findEnabledByEvent(organizationId, event)
   │
   └─▶ for each matching Workflow:
          ├─▶ evaluateWorkflowCondition(workflow.condition, payload.entity)
          │      no match → skip, nothing logged
          └─▶ WorkflowActionExecutorService.execute(workflow.actions, payload)
                 ├─▶ CREATE_ACTIVITY        → ActivitiesService.create(...)
                 ├─▶ GENERATE_AI_EMAIL       → AiService.generateEmailDraft(...)
                 └─▶ GENERATE_AI_NEXT_ACTION → AiService.generateRecommendation(...)
```

`POST /workflows/:id/test` (the sprint's explicit manual-test
requirement) runs the exact same `WorkflowActionExecutorService.execute`
call directly — against caller-supplied sample field values instead of a
real event — deliberately bypassing the `enabled` check, since testing a
Workflow before switching it on is the whole point of that endpoint.

### Why EventEmitter2, not a direct service call

The architecture diagram in this sprint's brief shows "Business Service
→ `WorkflowService.handleEvent(...)`," which reads like a direct method
call. Implemented literally, that would mean `DealsModule` importing
`WorkflowsModule` — but `WorkflowsModule` needs `ActivitiesModule` (to
actually create Activities) and `ActivitiesModule` already imports
`DealsModule` (to validate `dealId`). That closes a module cycle
`DealsModule → WorkflowsModule → ActivitiesModule → DealsModule`, and
unlike the existing, deliberate Deals↔Pipelines/Contacts↔Companies
`forwardRef()` cycles (which are direct, two-module pairs), this one
would run three modules deep and require retrofitting `forwardRef()`
into `ActivitiesModule`'s already-shipped, working imports — a change to
"completed sprint behavior" this sprint's brief explicitly says to avoid
unless required.

`EventEmitter2` (`@nestjs/event-emitter`, registered once via
`EventEmitterModule.forRoot()` in `app.module.ts` — global by default,
so it's injectable anywhere with zero additional module imports) removes
the cycle entirely: `DealsService`/`ContactsService`/`CompaniesService`
depend on nothing new but `EventEmitter2` itself, and `WorkflowsModule`
depends only on `ActivitiesModule` and `AiModule` — both one-directional,
neither imports `WorkflowsModule` back. `WorkflowsService.handleEvent`
is an `@OnEvent` listener discovered app-wide by NestJS's own
`DiscoveryService`, not a provider any other module needs to import to
reach. This is the standard, idiomatic NestJS pattern for exactly this
shape of problem — decoupling "something happened" from "something
should react to it" — and it happens to be a closer, more literal match
for the brief's own arrows (an event flowing one direction, a listener
reacting) than a direct dependency injection would have been.

One implementation pitfall worth naming: `@OnEvent(['DEAL_CREATED', 'DEAL_UPDATED', ...])`
(a single decorator call with an array of event names) is documented as
supported, but with the installed `@nestjs/event-emitter`/`eventemitter2`
versions it silently registered ONE listener for the literal, comma-joined
string `'DEAL_CREATED,DEAL_UPDATED,...'` instead of five real listeners —
verified live via `EventEmitter2.eventNames()`, which showed exactly that
one malformed entry, and confirmed no event ever actually matched
(`emitAsync` returning `[]`) until switched to five stacked
`@OnEvent('EVENT_NAME')` decorators on the same method, which registers
five real, independent listeners. Documented here because it produces no
error, no warning, no failed request — just a workflow that silently
never runs, the kind of failure that's easy to ship unnoticed.

### Why synchronous execution

Per the sprint's explicit exclusions (no queue, no cron, no background
worker), every Workflow action finishes before the triggering request
returns — `emitAsync` (not the fire-and-forget `emit`) is what makes
this true: it awaits every listener, and `WorkflowActionExecutorService`
awaits every action within a Workflow, in order. A `GENERATE_AI_EMAIL`
or `GENERATE_AI_NEXT_ACTION` action calls the same local model every
other AI feature in this app does — meaning creating a Deal that
triggers such a workflow can genuinely take 15-30 seconds to respond,
the same latency an AI Assistant card's "Generate" button already
carries, just moved to a different trigger. This is the honest,
documented cost of "everything executes synchronously inside the
request" — the natural evolution path, explicitly out of scope here, is
a job queue (BullMQ/pg-boss) that a Workflow's execution gets pushed
onto instead of run inline, with `WorkflowActionExecutorService` itself
needing no changes — only what enqueues and dequeues the call would be
new.

### Failure handling

Two independent layers, matching the sprint's explicit rules:

- **Per-action**: `WorkflowActionExecutorService.execute` runs each
  action in a `try/catch` and always produces a `WorkflowActionResult`
  (`'success' | 'skipped' | 'failed'`) rather than letting one action's
  exception stop the loop — "if one action fails, remaining actions
  continue" holds by construction. `GENERATE_AI_EMAIL`/
  `GENERATE_AI_NEXT_ACTION` report `'skipped'` (not `'failed'`) when the
  triggering event has no Contact/Deal to target, and `'failed'` with
  the AI layer's own message when `AiService` returns
  `status: 'unavailable'` — verified live against this machine's known
  memory constraint: `POST /workflows/:id/test` against a
  `GENERATE_AI_NEXT_ACTION` action returned `status: 'failed'`,
  `message: 'AI recommendation unavailable.'` when Ollama couldn't
  allocate memory for `qwen3:4b`, with the Deal creation that triggered
  it still completing normally (201, not 500).
- **Per-workflow-event**: `WorkflowsService.handleEvent` wraps its
  entire body (finding matching Workflows, evaluating conditions,
  running actions) in one more `try/catch`, logging and swallowing any
  unexpected error — the same "automation failures must never break the
  CRM" posture Sprints 7-9 already apply to AI failures, extended to
  automation failures. A bug in this module can never turn a successful
  Deal/Contact/Company write into a failed HTTP response.

Every non-`success` outcome is logged server-side
(`WorkflowActionExecutorService`'s `Logger.warn`) and, for a manual test,
returned directly in the response — nothing is ever silently dropped.

### Database

```prisma
model Workflow {
  event       WorkflowEvent   // DEAL_CREATED | DEAL_UPDATED | DEAL_STAGE_CHANGED
                               // | COMPANY_CREATED | CONTACT_CREATED
  enabled     Boolean @default(true)
  conditions  Json?           // {field: value} — a single optional equality check
  actions     WorkflowAction[]
}
model WorkflowAction {
  type   WorkflowActionType   // CREATE_ACTIVITY | GENERATE_AI_EMAIL | GENERATE_AI_NEXT_ACTION
  order  Int
  config Json?                // CREATE_ACTIVITY only: {title, content, activityType}
}
```

`conditions` is deliberately one flat `{field: value}` pair, not an
arbitrary JSON rule tree — a plain HTML form (a field picker + a text
input) can only ever collect that much without becoming a rule-builder
UI, which the brief explicitly rules out. `WorkflowAction.organizationId`
is denormalized directly onto the row (one hop from `Workflow`) — the
same direct-scoped-lookup convention already applied to `PipelineStage`
(Sprint 5) and `DocumentChunk` (Sprint 9), kept for consistency even
though nothing in this sprint queries a `WorkflowAction` without its
parent `Workflow`. No execution-log table — a Workflow's automatic runs
are logged (server-side `Logger`, matching how AI generations are
logged, not persisted, in Sprints 7-9) rather than written to a new
table, and a manual test's result is returned synchronously in the HTTP
response; this keeps the schema to exactly the two tables the brief
names ("Do not add unnecessary tables").

### API

| Endpoint                       | Does                                                                                            |
| ------------------------------ | ----------------------------------------------------------------------------------------------- |
| `POST /workflows`              | Create — name, event, optional condition, 1+ actions.                                           |
| `GET /workflows`               | Paginated list, searchable, filterable by event/enabled.                                        |
| `GET /workflows/:id`           | Full Workflow, including its ordered actions.                                                   |
| `PATCH /workflows/:id`         | Update — full-form-save semantics (see below).                                                  |
| `DELETE /workflows/:id`        | Soft-delete.                                                                                    |
| `PATCH /workflows/:id/enable`  | Enable — resumes automatic execution.                                                           |
| `PATCH /workflows/:id/disable` | Disable — automatic execution stops immediately.                                                |
| `POST /workflows/:id/test`     | Runs the Workflow's actions for real, against caller-supplied sample data, bypassing `enabled`. |

All eight: valid access token required, Organization-scoped,
rate-limited (its own `ThrottlerModule.forRoot`, guarding the whole
controller — same posture as `DocumentsController` — since `test` can
trigger a real AI call). Every route resolves `organizationId` from
`@CurrentUser()`, never a request
body/param, and every repository method bakes it into the WHERE clause,
same enforcement as every other module in this codebase.

**On `PATCH /workflows/:id`'s `conditions`/`actions` semantics:**
`actions` follows the established "undefined = leave untouched; an array
(possibly empty… though a Workflow always needs ≥1) fully replaces the
list" convention (same as Deal/Contact/Company `tagIds`). `condition` is
tied to the same signal: whenever `actions` OR `condition` is present in
a PATCH body, `conditions` is fully replaced (and cleared if `condition`
was omitted) — because `WorkflowForm` always resubmits the Workflow's
complete state on save, the only genuinely partial update in practice is
`setEnabled`'s `{enabled}`-only call, which correctly leaves `conditions`
untouched.

### Frontend

`/automation` — a plain list (Card rows, like `/pipelines`, not a
paginated DataTable: an Organization's automation rule count is small by
nature, each one hand-authored) showing every Workflow's event,
condition, and action count as badges, with Test/Edit/Disable/Delete
per row and the manual test's result rendered inline (no modal, no
navigation away). `/automation/new` and `/automation/[id]/edit` share
one `WorkflowForm` component — the sprint's "simple visual builder":
an Event `Select`, an optional Condition (a field `Select` scoped to a
fixed, known-safe list of fields — `WORKFLOW_CONDITION_FIELDS` in
`@agentcrm/types` — plus a text `Input`), and an Actions list (add/
remove/reorder via ↑/↓ buttons, same reordering idiom as Sprint 5's
Pipeline Stages — no drag-and-drop). A `CREATE_ACTIVITY` action's Title/
Content fields show the four supported `{{token}}` placeholders inline
as a hint rather than requiring a separate help page.

### Security

- Every Workflow/WorkflowAction is Organization-scoped, enforced at the
  repository layer exactly like every other table.
- Cross-tenant execution isolation: `findEnabledByEvent` filters by
  `organizationId` before `event`, so an event on one tenant can never
  evaluate, let alone run, another tenant's Workflow — verified live
  (a Contact created under a second, freshly-registered Organization
  produced zero Activities, despite the first Organization having an
  active `CONTACT_CREATED` Workflow).
- `POST /workflows/:id/test` still requires the caller to own the
  Workflow being tested (`organizationId` match, 404 otherwise) — it
  bypasses `enabled`, never tenant ownership.
- A `CREATE_ACTIVITY` action's `{{token}}` substitution only recognizes
  four fixed, known-safe field names — no arbitrary property access, no
  way to reach into the raw event payload beyond what's whitelisted.

### Performance

- Zero-listener workflows (Organizations that haven't built any
  automation yet) add one indexed, empty-result query per relevant
  event — `(organizationId, event, enabled)` is a composite index built
  for exactly this lookup shape.
- A workflow with no actions that end up needing the AI layer resolves
  in low single-digit milliseconds (verified: `CREATE_ACTIVITY`-only
  runs completed well under 100ms in testing); only `GENERATE_AI_*`
  actions carry real latency, and only when they actually run (a
  `GENERATE_AI_EMAIL` action on an event with no Contact skips itself
  immediately, no AI call made).
- No batching, no debouncing across events — each event runs its
  matching Workflows independently and immediately, which is exactly
  the synchronous, no-queue contract this sprint asks for; a very high
  event-creation rate with expensive AI actions attached is the
  documented case where the future job-queue upgrade (see "Why
  synchronous execution" above) would matter.

## AI Chat Assistant

Sprint 11. Every AI feature before this one is a single question with a
single answer — click "Generate," get one result, done. This sprint adds
the first **multi-turn** interface: a persisted Conversation a user
returns to, asks follow-up questions in, renames, and deletes — grounded
in the same knowledge base Sprint 9's one-shot RAG query already
searches, using the same `RetrievalService`, the same `AiService`, the
same graceful-degradation contract.

### Scope boundary — what this explicitly is not

This is **not** an agent. There is no planning loop, no multi-step
reasoning about what to do next, no tool calling, no ability to take any
action on the CRM (create/update/delete anything), no LangGraph, and no
background execution. Every turn is the same fixed, linear pipeline —
retrieve, build one prompt, generate one answer, persist, return — never
a model deciding what to do next or invoking a function. The `SYSTEM`
role exists in `ConversationMessageRole` (per the brief's exact schema)
but no code path in this sprint ever writes one — it's there so a future
system-prompt-as-a-persisted-message feature is additive, not a
migration.

### Conversation flow

```
User sends a message (conversationId optional)
   │
   ▼
ChatController → ChatService.sendMessage
   │
   ├─ conversationId omitted → create Conversation (title derived from
   │     this message, no AI call — see "Title generation" below)
   ├─ conversationId present → load it (org+user-owned, else 404)
   │
   ├─▶ ConversationMessagesRepository.create(role: USER, content: message)
   │     — saved immediately, before retrieval/generation even start
   │
   ├─▶ ConversationMessagesRepository.findRecent(conversationId, 10)
   │     — last 10 messages, oldest dropped first, includes the message
   │       just saved above
   │
   ├─▶ RetrievalService.search(message, organizationId)   ← Sprint 9, reused
   │     0 matches → deterministic "I don't know" short-circuit (no LLM call)
   │
   ├─▶ formatConversationHistory(history) + formatChunksForPrompt(chunks)
   ├─▶ AiService.generateChatAnswer('chat-answer', {history, context, query}, ...)
   │     ──▶ PromptRegistry → PromptBuilder → ModelRouter → LocalModelProvider
   │     ──▶ parseAiChatContent → validated {answer, confidence}
   │
   ├─▶ ChatService assembles `sources` itself from real retrieval results
   ├─▶ ConversationMessagesRepository.create(role: ASSISTANT, content, metadata: {sources, confidence})
   └─▶ return {status, conversationId, messageId, answer, sources, confidence, ...}
```

`POST /chat/conversations/:id/regenerate` runs the identical
retrieve→prompt→generate→persist pipeline (factored into one private
`generateAndPersist` method both call — no duplicated logic between
"send" and "regenerate"), just sourcing its `query` from the conversation's
last message instead of a fresh request body.

### Why the user message is always saved

The USER message is persisted **before** retrieval or generation ever
run — not after a successful answer. If the AI call then fails (provider
down, malformed output), the question the user actually asked is still
there; only the reply is missing. This is what makes "Retry" work without
resending: the frontend's retry button calls
`POST /chat/conversations/:id/regenerate`, which finds that dangling USER
message (the conversation's last message, with no ASSISTANT reply after
it) and generates the missing answer for it — the exact same code path
used to regenerate an already-answered turn (the only difference is
whether a stale ASSISTANT message needs deleting first). Verified live:
after a genuine Ollama failure (`reason=invalid_response`), the
conversation's history still showed the user's question; calling
`regenerate` against it produced a real, correctly-grounded, context-aware
answer, with no duplicate or orphaned messages left behind afterward.

### Message persistence

`Conversation` and `ConversationMessage` are exactly the two tables and
the exact field lists the sprint brief specifies — deliberately no more:

- **No embeddings** — a chat turn's relevance to future retrieval is
  recomputed fresh via `RetrievalService` every time (the same as any
  other RAG query), never cached as a stored vector on the message.
- **No token counts** — this sprint doesn't add usage/cost tracking;
  `AiService`'s existing `Logger` calls (entity + duration + outcome) are
  the only operational telemetry, matching every other AI feature in
  this codebase.
- **No memory summaries** — the last 10 messages are used verbatim
  (each clamped to 500 chars when stuffed into the prompt — see
  `format-conversation-history.util.ts`), never compressed into a
  running summary. Message 11 and older simply fall out of context on
  the next turn; nothing replaces them.
- **No `organizationId` on `ConversationMessage`** — a deliberate
  departure from Sprint 9/10's DocumentChunk/WorkflowAction convention
  of denormalizing the tenant column onto every child row. Here, every
  access path to a Conversation's messages is already mediated through
  `ConversationsService.assertOwned` resolving and org **and user**
  -scoping the parent Conversation first — a second scoping column on
  the message row itself would be redundant, not defense-in-depth, and
  the brief's schema is explicit about the message's field list. See
  `prisma/schema.prisma`'s `ConversationMessage` comment.
- **`metadata` (Json, nullable)** carries an ASSISTANT message's
  `sources`/`confidence` — exactly enough to redisplay a past answer's
  citations on reload without re-running retrieval. USER/SYSTEM rows
  leave it null.

### Why a Conversation is user-private, not Organization-shared

Unlike a Document (Sprint 9) or a Workflow (Sprint 10) — both visible to
the whole Organization — a Conversation is scoped to `organizationId`
**and** `userId` together, on every single query
(`ConversationsRepository`'s methods all take both). Docs/02_DATABASE.md
describes "AI Chats" as "a single conversation session between a user and
the AI agent" — a private thread, not a shared team record, matching how
every mainstream chat product treats conversation history. Verified live:
a second, freshly-registered Organization's user saw zero conversations
and got a 404 fetching the first Organization's conversation directly by
ID — the standard cross-tenant check this codebase applies everywhere.
(Same-Organization, different-user isolation follows from the identical
`findById(id, organizationId, userId)` WHERE clause — verified by code
inspection, not a live second-user test, since this Organization's seed
data has only one member.)

### Title generation

A Conversation's title is derived from the first user message directly —
**no AI call**. The sprint's own Chat Flow lists "generate title" as a
step before "retrieve RAG context," i.e. from the raw message text alone,
not from anything the model produces; an AI-generated title would need
its own prompt call, doubling first-message latency for a cosmetic label
the user can already overwrite via `PATCH /chat/conversations/:id/title`
(rename, tested live: renaming immediately updates the sidebar).
`generateConversationTitle` just collapses whitespace and truncates to
~60 characters at a word boundary.

### Prompt

`chat-answer`'s `requiredVariables`: `history`, `context`, `query`. Same
`{answer, confidence}`-only JSON contract as Sprint 9's `rag-answer` —
the model is never asked for `sources`; `ChatService` attaches those
itself from real `RetrievalService` results (`ChatSource[]`), same "never
trust the model for citations" rule this sprint's own brief restates.
System prompt, verbatim intent: _"You are a CRM assistant. Only answer
using the retrieved CRM context. If the context is insufficient, say you
don't know. Never invent information. Be concise. Always cite which
source document(s) your answer draws from."_ `parseAiChatContent` is
strict on `answer` (missing/empty → `invalid_response`) and permissive on
`confidence` (defaults to `'low'`) — structurally identical to
`parseAiRagAnswerContent`, kept as its own function so chat's parsing can
diverge later without touching the one-shot RAG endpoint.

### Retrieval integration

`ChatService` calls `RetrievalService.search(message, organizationId)` —
the exact same method, same top-5/≥0.35-similarity-floor/in-memory-cosine
behavior Sprint 9's `RagAnswerService` uses, imported by having
`RagModule` export `RetrievalService` and `DocumentsRepository` (previously
unexported — nothing outside `rag/` needed them before this sprint) for
`ChatModule` to import. **Zero retrieval logic is duplicated**: the
query used for retrieval is always the _current_ user message alone
(never the whole conversation history) — history informs the _prompt_
the model reasons over, not what gets searched, keeping retrieval's
behavior identical to the one-shot RAG endpoint regardless of how deep
into a conversation a question is asked.

### API

| Endpoint                                  | Does                                                                                                                                                        |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /chat`                              | `{conversationId?, message}` → grounded answer; creates a Conversation if `conversationId` is omitted.                                                      |
| `GET /chat/conversations`                 | Paginated list of the caller's own Conversations, most recently active first.                                                                               |
| `GET /chat/conversations/:id`             | Full turn-by-turn history.                                                                                                                                  |
| `DELETE /chat/conversations/:id`          | Soft-delete.                                                                                                                                                |
| `PATCH /chat/conversations/:id/title`     | Rename.                                                                                                                                                     |
| `POST /chat/conversations/:id/regenerate` | Re-runs generation for the last turn — replaces a stale ASSISTANT reply, or fills in a missing one after a prior failure. Never regenerates a USER message. |

All six: valid access token required, Organization **and** User-scoped,
rate-limited (own `ThrottlerModule.forRoot`, guarding the whole
controller — `POST /chat` and `.../regenerate` are the two routes that
trigger a real AI call).

### Frontend

`/chat` — a single two-pane page (`ConversationSidebar` +
`ChatThread`), no per-conversation route (`/chat/[id]`) — conversation
selection is local component state, not a URL param, matching the
"keep it simple" posture of this app's other compact panels. After
**every** send/regenerate call, the frontend re-fetches the full
conversation from `GET /chat/conversations/:id` rather than patching
local message state — the server's persisted history is always the
source of truth, which is what keeps a brand-new conversation, a failed
generation, and a regenerate all correct through one code path instead
of three different local-state-merging branches. The one exception is a
single optimistic USER bubble appended immediately on send, purely so
the UI doesn't feel like it swallowed the keystroke during the 15-30s a
real generation takes — it's discarded and replaced by the real
persisted message on the very next re-fetch.

**Design choices worth calling out:**

- **No streaming, no typing animation** — explicitly out of scope this
  sprint. A message simply appears once the request resolves, the same
  "loading state, then result" pattern `AiSummaryCard`/`AiAssistantCard`/
  `AiRagPanel` already use. See "Future streaming" below for what would
  actually change to add it.
- **Markdown only on ASSISTANT messages** — reuses `MarkdownContent`
  (Sprint 4) as-is; USER messages render as plain, pre-wrapped text,
  since a user's own typed question has no reason to be interpreted as
  markdown.
- **Rename is inline**, not a modal or a separate page — a pencil icon
  turns the sidebar title into an `Input`; Enter commits, Escape cancels.
- **Copy button per ASSISTANT message** (`navigator.clipboard.writeText`),
  matching Sprint 8's `EmailDraftContent` "copy, never send" precedent —
  chat has no "send on the user's behalf" capability either.
- **Auto-scroll** via a bottom sentinel `<div>` and
  `scrollIntoView({behavior:'smooth'})`, re-run whenever the message
  count or sending state changes.

### Security

- Every Conversation/message access path resolves `organizationId` **and**
  `userId` from `@CurrentUser()` — never client-supplied — and
  `ConversationsService.assertOwned` is the one method both
  `ConversationsService` and `ChatService` call before touching a
  Conversation's messages, so there's exactly one place tenant+user
  ownership is enforced, not one per route.
- Rate-limited (see API section) — `POST /chat` and `.../regenerate` are
  the two AI-triggering routes, same "protect the local model from being
  hammered" posture as every other AI-triggering controller.
- No document content, conversation content, or prompts are logged —
  `AiService.generateChatAnswer`'s `Logger` calls carry only the
  Conversation id, duration, and outcome, same discipline as every prior
  AI generation method.
- Known, accepted limitation, same as Sprint 9's RAG endpoint: prompt
  injection via uploaded document content is not specifically defended
  against beyond the system prompt's own instructions — a general open
  problem for any RAG system, not new to this sprint.

### Performance

- Retrieval is capped at 5 chunks (Sprint 9's `TOP_K`), history at 10
  messages, each history message clamped to 500 characters when rendered
  into the prompt — three independent bounds keeping prompt size
  predictable regardless of how long a conversation or an individual
  message gets.
- The zero-match short-circuit (no relevant chunks → skip the LLM call
  entirely) applies identically to chat — verified live, a
  knowledge-base-irrelevant question resolved in ~0.5s versus 15-30s for
  a real generation.
- Every send/regenerate does one extra `GET` round-trip on the frontend
  (the full-conversation re-fetch) — negligible next to the AI call
  itself, and traded deliberately for correctness (see "Frontend" above)
  over the complexity of local-state patching.

### AI-readiness explanation

Chat is where this codebase's AI layer first has to hold **state across
requests** — every earlier sprint's `AiService` call was stateless
(summarize this record, answer this one question). `ChatService` proves
out exactly the pieces a future agent would need without building one:
a durable conversation record, bounded context-window management, and
retrieval integration that doesn't care how many turns deep it's called
from. The natural next step this sprint deliberately stops short of —
tool calling — would slot into the _same_ `AiService.generateChatAnswer`
call site by extending the provider `complete()` request with a `tools`
array (see `ai/tools/` — already scaffolded, still unexecuted since
Sprint 6) and having `ChatService` execute any returned tool call through
the same Service layer a human-triggered request would use, never a
private, unaudited path to the database.

### Future streaming

**Streaming-ready architecture, not actual streaming** — the sprint
brief's own framing. What "ready" means concretely: `AiService.generateChatAnswer`
already returns a discriminated `{status:'ok'|'unavailable'}` result
shape a Server-Sent-Events or WebSocket layer could wrap without
changing; `LocalModelProvider.complete()` calls Ollama with `stream:
false` today (see `local-model.provider.ts`) — switching that flag and
having the Provider yield incremental tokens instead of one completion
is a Provider-layer change, not a rewrite of `ChatService`,
`ConversationsService`, or anything above the AI Service boundary. The
one real complication future streaming would need to solve: `answer`
today is validated as a single complete JSON payload
(`parseAiChatContent`) _after_ the full response arrives — a token-by-
token stream can't be JSON-parsed mid-flight, so streaming would need
either a non-JSON streaming response format for chat specifically, or
client-side incremental Markdown rendering of a plain-text stream with
`sources` delivered as a final trailing event once retrieval-attached
data is available. Not built here — flagged as the concrete next design
decision, not hand-waved.

### Future agents — built, Sprint 12

The scope boundary section above described the additive upgrade path
this sprint deliberately stopped short of. **Sprint 12 built exactly
that path** — see [AI Agent (Tool Calling)](#ai-agent-tool-calling)
below: `ChatService`'s no-tool fallback is now one branch of a larger
decision (`AgentService`), tool calls execute through the exact same
Service layer a human-triggered request already uses, and every call is
permission-checked before it runs. What Sprint 12 still deliberately
does **not** add — multi-tool planning, autonomous execution, agent
memory, LangGraph/ReAct — is documented in that section's own "Future
multi-tool planning" note, following the same "extend the boundary
explicitly, sprint by sprint" discipline this note itself modeled.

## AI Agent (Tool Calling)

Sprint 12. Every sprint before this one is read-only from the AI's
perspective — Sprint 11's chat retrieves and answers, but can't change
anything. This sprint gives the AI exactly one new capability: **decide
whether ONE registered tool would help with the user's message, and —
for tools that only read data — run it immediately; for tools that
write data, propose it and wait for a human to explicitly confirm.**
This is tool **calling**, not an agent: there is no planning loop, no
multi-step tool chains, no memory beyond a single decision, and nothing
runs in the background.

### Scope boundary — what this explicitly is not

No autonomous retries, no recursive planning, no calling more than one
tool per message, no LangGraph, no ReAct loop, no agent memory across
messages beyond what Sprint 11's Conversation history already provides,
no background workers, no calls to any external API. A tool call either
completes within the same request that proposed it (read tools) or
within the very next request the human explicitly makes (write tools,
via `POST /agent/confirm`) — never asynchronously, never unattended.

### Agent architecture

```
User message
   │
   ▼
ChatController-style thin AgentController → AgentService.decide()
   │
   ├─▶ ToolDispatcherService.decide(message)
   │      ──▶ AiService.generateToolDecision('tool-decision', {tools, query}, ...)
   │      ──▶ PromptRegistry → PromptBuilder → ModelRouter → LocalModelProvider
   │      ──▶ parseAiToolDecisionContent → {tool, arguments, confidence}
   │
   │   tool is null, or names an unregistered tool
   │      ──▶ AgentService delegates straight to ChatService.sendMessage
   │           (Sprint 11's exact RAG-chat pipeline — "Invalid tool → AI
   │           replies normally")
   │
   ├─▶ ToolRegistryService.get(tool)            ← Sprint 6, reused as-is
   ├─▶ ToolValidationService.validate(tool, arguments, user)
   │      permission check (user.permissions vs tool.requiredPermission)
   │      argument shape check (type/required/enum/id-format)
   │      throws 403/400 — never a 500 — on failure
   │
   ├── tool.category === 'read'  ──▶ execute now (see below)
   └── tool.category === 'write' ──▶ return {requiresConfirmation: true}
                                       and STOP — nothing executes yet
```

Execution (shared by an immediate read-tool run and a confirmed
write-tool run):

```
ToolExecutorService.execute(tool, args, organizationId, userId)
   │  dispatch table — one call into an existing business Service
   ├─▶ ContactsService / CompaniesService / DealsService /
   │   ActivitiesService / PipelinesService — the SAME methods a
   │   human-triggered REST request would call
   ▼
ToolExecutionResult {success, data?, error?}   ← never throws past here
   │
   ▼
AiService.generateToolResponse('tool-response', {query, toolName,
   toolArguments, toolResult}, ...)
   ──▶ PromptRegistry → PromptBuilder → ModelRouter → LocalModelProvider
   ──▶ parseAiChatContent (reused from Sprint 11) → {answer, confidence}
   │
   ▼
Saved as an ASSISTANT ConversationMessage (metadata carries `toolResult`)
   │
   ▼
AgentResponse{status:'ok', result: {answer, toolResult, ...}}
```

### Tool-calling flow

`POST /agent/decide` is the single entry point a chat message goes
through. Three outcomes, all returned as one `AgentResponse` shape:

1. **No tool applies** (including an invalid/hallucinated tool name) —
   `AgentService` calls `ChatService.sendMessage` directly, so a plain
   question behaves _identically_ to Sprint 11, same latency, same
   grounding, same citations. This is not a fallback bolted on after
   the fact — it's the literal first branch checked.
2. **A READ tool applies** — validated, executed immediately (no
   confirmation — reading data has no side effect worth gating), and a
   finished, natural-language answer comes back in the same request.
3. **A WRITE tool applies** — validated but **not executed**. The
   response carries `requiresConfirmation: true` plus the exact
   `tool`/`arguments` the frontend should show the user. Nothing is
   persisted as an assistant reply yet, since nothing has happened.

`POST /agent/confirm` is the only path that can execute a write tool. It
takes the frontend's echoed `tool`/`arguments` and **re-validates both
from scratch** — permission and argument shape are checked exactly as
if this were the first time either had been seen, never trusting that
"the user clicked confirm" alone makes previously-validated arguments
still valid (a stale or tampered request body is exactly what this
guards against).

### Why the user message is always saved (again)

Same rule Sprint 11 established for chat, extended here: when a tool is
involved, `AgentService` — not `ChatService` — owns creating/loading the
Conversation and saving the user's message, since `ChatService.sendMessage`
is never called on the tool-decision branches (calling it would save the
message a second time). This is why `AgentModule` needs `ChatModule`'s
exported `ConversationsService`/repositories directly, not just
`ChatService`.

### Tool registry

Reused from Sprint 6 (`apps/api/src/ai/tools/`), extended with exactly
one new tool this sprint — `get_pipeline` (the sprint brief's sixth READ
tool; the other five, plus all three WRITE tools, were already
scaffolded). `ToolRegistryService` itself, `ToolDefinition`'s shape, and
every existing tool definition are untouched — Sprint 12 is the first
code that actually **executes** what Sprint 6 only ever declared.
`GET /agent/tools` exposes the same registry a future Developer Mode
Tool Registry UI would read (per Sprint 6's own design intent) — there
is exactly one list, never a UI-side copy that can drift.

| Tool                                                                                          | Category | Calls                                                                                                                     |
| --------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------- |
| `find_contact`, `find_company`, `find_deals`, `find_activities`, `search_crm`, `get_pipeline` | read     | `ContactsService`/`CompaniesService`/`DealsService`/`ActivitiesService`/`PipelinesService`'s existing `findAll`/`findOne` |
| `create_activity`, `create_deal`, `update_deal`                                               | write    | `ActivitiesService.create`, `DealsService.create`, `DealsService.move`/`update`                                           |

### Tool executor

`ToolExecutorService` is a dispatch table, not business logic — every
branch is a one- or two-line call into an existing Service, the exact
same method a human-triggered REST request already calls. If a tool
name reaches its `default` branch, that's a registry/executor drift bug
(a tool was declared but never wired to an execution), not a runtime
condition to handle gracefully. Every call is wrapped in one shared
try/catch (`execute()`), so a Service throwing for a legitimate business
reason (a foreign `pipelineId`, a duplicate name) becomes
`{success: false, error}` — never an unhandled 500 — and gets explained
to the user in plain language by `generateToolResponse` instead of
crashing the request. Verified live: confirming `create_deal` with a
well-formed but nonexistent `pipelineId` returned `HTTP 201` with a
natural-language explanation of exactly what went wrong.

### Permission enforcement

`ToolValidationService` checks the caller's **live** Permission set
(`AuthenticatedUser.permissions`, resolved fresh from their Role on
every request — see `JwtStrategy`) against the tool's declared
`requiredPermission`, before anything else. The AI agent has no
standing authority of its own — it can only do what the user it's
acting on behalf of could already do directly, the same posture
docs/04_ARCHITECTURE.md §7 describes for tool calling in general.

**A real, load-bearing gap this sprint had to close first:** the CRM
resource permission keys every tool definition already referenced since
Sprint 6 (`contact:read`, `deal:write`, etc.) had never actually been
seeded — the Permission table held only four org-management keys, and
`MEMBER` held none of them at all. Enforcing tool permissions against
that seed data as-is would have denied every tool call for every user.
This sprint extends `prisma/seed.ts` with the ten CRM resource keys and
grants all of them to every seeded Role (`OWNER`/`ADMIN`/`MEMBER`) —
matching the fact that no direct REST endpoint in this app restricts
Contacts/Companies/Deals/Activities/Pipelines by Role today, so the
agent's tool-calling path starts with the _same_ effective access a
member already has through the UI, not a more restrictive one. The
enforcement itself is fully real and independently revocable — verified
live by deleting `activity:write` from `OWNER`'s granted permissions,
confirming `POST /agent/confirm` on `create_activity` returned a clean
`403 Forbidden`, then restoring the grant and confirming it worked
again.

**Deliberately not re-checked here:** entity existence and Organization
ownership (does this `dealId` actually belong to this Organization).
That's already enforced by the exact Service methods `ToolExecutorService`
calls — re-implementing it in the validation layer would be exactly the
duplicated CRM logic the brief's "Business Services MUST remain the only
place where CRM logic exists" rules out. A tool call referencing a
foreign/nonexistent entity still fails safely, as a caught exception
`ToolExecutorService` turns into a graceful explanation — never a
successful cross-tenant write.

### API

| Endpoint              | Does                                                                                                                                          |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /agent/decide`  | `{conversationId?, message}` → falls through to normal chat, executes a read tool immediately, or returns a write tool awaiting confirmation. |
| `POST /agent/confirm` | `{conversationId, tool, arguments}` → re-validates and executes a previously-proposed write tool.                                             |
| `GET /agent/tools`    | Lists every registered tool (name, description, category, parameters, required permission).                                                   |

All three: valid access token required, Organization **and** User-scoped
(reusing `ConversationsService.assertOwned`), rate-limited (own
`ThrottlerModule.forRoot` — `decide` and `confirm` both trigger real AI
calls).

### Frontend

`/chat` (Sprint 11) is extended, not replaced: sending a message now
calls `POST /agent/decide` instead of `POST /chat` directly — a strict
superset of the old behavior, since the backend's own first branch is
"delegate to the exact old pipeline." The only new UI surface is a
`ToolCard` (`components/chat/tool-card.tsx`): shown when a response
carries `requiresConfirmation: true`, rendering the humanized tool name,
every argument as a `key: value` row, and Confirm/Cancel buttons. The
message input is disabled while a confirmation is pending — one thing
awaiting a decision at a time. Cancel is purely local (no backend call —
nothing was ever executed, so there's nothing to undo); Confirm calls
`POST /agent/confirm` and, on success, clears the card and refreshes the
thread exactly like every other mutation on this page. A completed tool
exchange (read or confirmed write) shows a small "Tool ran
successfully"/"Tool failed" indicator on its message bubble, sourced
from the same `toolResult` Sprint 11's `ConversationMessage` shape was
extended to carry — so reloading a past conversation re-renders its
tool outcome without re-running anything.

### Error handling

Matches the sprint's own rules exactly:

- **Invalid tool** (null, or a name not in the registry) → `AgentService`
  falls through to `ChatService.sendMessage` — the AI just answers
  normally, no error surfaced at all.
- **Permission denied** → `403 Forbidden`, a structured, client-actionable
  error — verified live (see "Permission enforcement" above).
- **Validation failure** (missing required argument, wrong enum value,
  malformed id) → `400 Bad Request` — verified live for all three cases.
- **Tool failure** (the Service call itself throws) → never a `500`;
  `ToolExecutorService` catches it, and `generateToolResponse` explains
  it in plain language as a normal, successful HTTP response.

### Security

- Every tool call is permission-checked, argument-validated, and
  (transitively, via the Service it calls) Organization-scoped before
  anything executes — see "Permission enforcement" above.
- `organizationId` and the caller's `permissions` always come from
  `@CurrentUser()` (the verified access token) — never the client, never
  trusted from a request body.
- The model is never trusted for its own citations (Sprint 9's rule,
  unchanged) **or its own confirmation** — `POST /agent/confirm`
  re-validates a write tool's arguments as if seeing them for the first
  time, even though the frontend only ever echoes back exactly what
  `decide` displayed.
- Cross-tenant and cross-user isolation verified live: a second
  Organization's user received a `404` attempting to confirm against the
  first Organization's conversation.

### Performance

- Tool decisions carry no conversation history (unlike Sprint 11's chat
  answers) — a smaller, faster prompt, at the documented cost described
  in "Future multi-tool planning" below.
- A read tool's total latency is one tool-decision call plus one
  tool-response call — two local-model generations, not three or more;
  there is no intermediate "confirm you want to read this" round trip,
  since reads have no side effect worth gating.
- A write tool's cost is split across two requests (`decide` then
  `confirm`), each a single generation — the human's confirmation click
  is the only added latency, not additional model calls.

### AI-readiness explanation

This sprint is the first place the AI Service → Model Router → Provider
chain terminates in a real CRM write, not just a persisted message.
Everything built here — the Tool Registry (Sprint 6), permission-aware
execution, and the confirm-before-write gate — is exactly the
infrastructure docs/04_ARCHITECTURE.md §7 describes as necessary before
"let the AI take actions" can be trusted. The next natural extension
(explicitly out of scope here) is multiple tools per turn; nothing about
this sprint's schema, service boundaries, or validation layer would need
to change to add it — see "Future multi-tool planning" below.

### Future multi-tool planning

This sprint calls **at most one** tool per message, decided in a single,
history-free prompt. The natural extension — letting the model call a
tool, see its result, and decide whether a _second_ tool would help
before answering — is a real planning loop (closer to ReAct), which the
brief explicitly rules out. The additive path there: `ToolDispatcherService.decide`
would need to accept prior tool results as additional context (not just
the raw message), and `AgentService` would need a bounded loop (with a
hard iteration cap — never unbounded) instead of its current single
dispatch → validate → execute → respond sequence. `ToolExecutorService`
and `ToolValidationService` would not need to change at all — they
already execute and validate one tool call at a time, which is the exact
unit a planning loop would still call repeatedly.

### Future LangGraph integration

Nothing here is architecturally incompatible with LangGraph — the
opposite: `AiService`/`ModelRouterService`/`LocalModelProvider` are
already the one seam every model call passes through
(docs/04_ARCHITECTURE.md §6's "Orchestration frameworks like LangGraph
are invoked _inside_ this boundary, not wired directly into the
Business Layer"). Introducing LangGraph would mean replacing
`ToolDispatcherService`'s direct `AiService.generateToolDecision` call
with a LangGraph-orchestrated graph run that still, at its leaves, calls
`AiService` and `ToolExecutorService` exactly as today — the Business
Layer, the Tool Registry, and the permission/validation boundary would
all stay exactly where they are. Not built here, on purpose: a fixed,
one-tool decision is simpler to reason about, test, and secure than a
graph runtime, and the sprint brief is explicit that this sprint proves
tool calling works before reaching for an orchestration framework to
manage many of them.

## Email Integration

Sprint 13. Every prior sprint that touches an external system either
calls a hosted vendor API (the AI providers) or has no external system
at all (Contacts/Companies/Deals/Activities are pure CRM data). Email is
the first feature to speak a real network protocol to a server the user
supplies themselves — SMTP for sending, IMAP for fetching — with no
vendor SDK and no OAuth flow standing between this app and the mailbox.

### Scope boundary — what this explicitly is not

**No Gmail OAuth, no Microsoft Graph, no Exchange, no calendar
integration, no AI-generated replies, no message scheduling, and no
background workers.** A connected account is a plain username/password
SMTP+IMAP mailbox (the kind every email provider still supports
alongside OAuth, including Gmail via an app password). "Sync" always
means "the user clicked Sync, right now, in this request" — there is no
cron job, no queue, no polling process anywhere in this feature, mirroring
Sprint 10's "everything synchronous" discipline and Sprint 12's "no
background execution."

### EmailProvider architecture

The brief asks for an `EmailProvider` abstraction so "future providers
plug in easily" — the same instinct behind Sprint 6's `AIProvider`
interface (OpenAI/Claude/Gemini/local, one interface, `ModelRouterService`
picks one at call time). But SMTP and IMAP are not actually
interchangeable the way the four AI providers are: SMTP is send-only,
IMAP is fetch-only. Forcing them into one interface would mean half its
methods throw "not supported" on any real implementation — exactly the
kind of dishonesty this codebase's AI layer has avoided since Sprint 6.

So the abstraction is two smaller interfaces
(`apps/api/src/email/providers/email-provider.interface.ts`) that
together constitute what the brief calls "the EmailProvider abstraction":

- **`EmailSendProvider`** — `verifyConnection()` + `send()`. Implemented
  by `SmtpProvider` (wraps `nodemailer`).
- **`EmailFetchProvider`** — `verifyConnection()` + `fetchMessagesSince()`.
  Implemented by `ImapProvider` (wraps `imapflow` for the connection/
  fetch protocol and `mailparser` to turn each message's raw RFC822
  source into a structured object — addresses, subject, text/html
  bodies, attachment metadata).

A future provider (a hosted SMTP relay, a different IMAP host) only needs
to implement whichever of the two interfaces matches what it actually
does — "future providers plug in easily" still holds without pretending
SMTP and IMAP are the same job.

Both providers normalize every failure (wrong password, unreachable
host, a mid-sync protocol error) into one small vocabulary,
`EmailProviderError` with a `reason` of `connection_failed` /
`auth_failed` / `send_failed` / `sync_failed` — the same "never leak
provider-specific errors past the Provider boundary" pattern as
`AiProviderError` (Sprint 6).

### Encryption

SMTP/IMAP passwords are encrypted at rest with AES-256-GCM
(`apps/api/src/email/crypto/email-credential-cipher.ts`), keyed by a
required `EMAIL_ENCRYPTION_KEY` environment variable (64 hex characters
— validated at startup in `env.validation.ts`, same "must look right or
throw" discipline as the JWT key pair). Storage format is
`iv:authTag:ciphertext`, each hex-encoded, with a fresh random IV per
encryption. A password is decrypted exactly once per operation — inside
`EmailSyncService.sync` / `EmailSendService.send` / `EmailService.connectAccount`,
immediately before opening a real SMTP/IMAP connection — and the
plaintext never leaves that function's stack frame: not logged, not
included in any DTO, not cached. `EmailAccountResponseDto` doesn't
declare a password field at all, so there is no code path that could
accidentally serialize one.

### Database

Three new tables (`prisma/schema.prisma`), all Organization-scoped:

- **`EmailAccount`** — one connected mailbox. Scoped to both
  Organization and the User who connected it (private, like Sprint 11's
  `Conversation` — a mailbox is a personal inbox, not an
  Organization-wide resource). Carries both SMTP and IMAP host/port/
  secure/username plus the encrypted password for each, `status`
  (`CONNECTED`/`DISCONNECTED`/`ERROR`), `lastError`, and the incremental-
  sync cursor `lastSyncedUid`. `@@unique([organizationId, emailAddress])`
  is enforced at the database level regardless of soft-delete state —
  see Interview Questions for the real bug this caused and how it was
  fixed.
- **`EmailMessage`** — one synced or sent email. `organizationId` is
  denormalized onto this row, same precedent as `DocumentChunk`/
  `WorkflowAction`/`PipelineStage` in earlier sprints, since search/list/
  link queries filter messages directly rather than joining through
  `EmailAccount` first. `messageId` (the RFC822 Message-ID header) is
  unique per account; `threadId` groups a reply chain (see Threading
  below); `contactId`/`companyId` are populated by `EmailLinkingService`.
- **`EmailAttachment`** — metadata only (`filename`, `contentType`,
  `sizeBytes`). No `data`/`storageKey` column — per the brief's "no
  downloading attachment files, metadata only," there is nothing to
  fetch later, only what `mailparser` reported while parsing the message.

### Sync flow (incremental, IMAP-UID-cursor)

`EmailSyncService.sync()` — triggered only by `POST /email/accounts/:id/sync`
("Manual sync," no automatic trigger):

1. Decrypt the account's IMAP password; build `EmailAccountCredentials`.
2. Call `ImapProvider.fetchMessagesSince(credentials, account.lastSyncedUid, 50)`.
   - If `lastSyncedUid` is `null` (never synced), fetch only the most
     recent 50 messages by sequence number — not the whole mailbox
     history. A deliberate, documented performance trade-off: the first
     sync of a mailbox with years of history must still return inside
     one synchronous HTTP request.
   - Otherwise, fetch only messages with UID greater than the cursor. If
     `lastSyncedUid + 1 >= mailbox.uidNext` (nothing new since last
     time), skip the fetch entirely rather than issuing a `"N:*"` UID
     range IMAP servers special-case to still return the highest-UID
     message even when `N` exceeds every real UID.
3. For each fetched message: skip it if `(emailAccountId, messageId)`
   already exists (dedup — an overlapping fetch window must never insert
   a duplicate row); otherwise resolve its `threadId` (see below), call
   `EmailLinkingService.resolveLinks`, and insert the `EmailMessage` +
   its `EmailAttachment` rows.
4. Advance `lastSyncedUid` to the highest UID seen, set `status: CONNECTED`,
   clear `lastError`, stamp `lastSyncedAt`. On any provider failure, the
   account is marked `status: ERROR` with `lastError` set to the real
   reason, and the failure is surfaced to the caller as `502 Bad Gateway`.

### Sending flow

`EmailSendService.send()` — `POST /email/accounts/:id/send`:

1. Decrypt the account's SMTP password.
2. If `inReplyToMessageId` was supplied, resolve the reply's `threadId`
   (see Threading).
3. Call `EmailLinkingService.resolveLinks` against the recipient
   addresses (a send links by **recipient**, since the CRM's own mailbox
   is the sender — the inverse of a sync, which links by **sender**).
4. Call `SmtpProvider.send()` — a real SMTP transaction. On success,
   save an `EmailMessage` with `direction: OUTBOUND, status: SENT`. On
   failure, **still save an `EmailMessage`**, with `status: FAILED` and a
   synthetic Message-ID — a failed send stays visible in Email History
   instead of silently vanishing — then rethrow as `502 Bad Gateway`.

### Linking algorithm ("Contact Linking")

`EmailLinkingService.resolveLinks(organizationId, counterpartyAddresses)`
— pure, read-only lookups, never a write:

1. For each candidate address (in order), call
   `ContactsService.findIdByEmailAddress` — an exact match against
   `Contact.email` within the Organization. The first hit wins;
   `companyId` is then resolved from that same address's domain (see
   step 2) and both are returned together.
2. If no Contact matched any candidate address, try each address's
   domain (the part after `@`) against `CompaniesService.findIdByDomain`
   — a match links the message to the Company alone, with `contactId`
   left `null`.
3. No match at all → both `null`. The message still syncs/sends
   normally; linking is best-effort, never a precondition.

**Never creates a Contact or Company** — the brief's "never duplicate
contacts" is enforced by construction: `EmailLinkingService` only calls
the two new read-only lookup methods added to `ContactsService`/
`CompaniesService` (`findIdByEmailAddress`/`findIdByDomain`), which
return `string | null` and have no create path.

### Threading

A message with no `inReplyTo` becomes its own thread root — its own
`messageId` becomes its `threadId`. A message **with** an `inReplyTo`
looks up the already-synced (or already-sent) message matching that
Message-ID, within the same `EmailAccount`, and inherits **its**
`threadId` — so a whole reply chain converges on one shared `threadId`
even for deep nesting (a reply to a reply to a reply). If the referenced
parent isn't found (not yet synced, or a reply to a message this account
never saw), the raw `inReplyTo` value is used directly as the `threadId`
— still groups replies together once the parent does eventually sync in,
because a `threadId` is a value, not a foreign key that has to point at
an existing row.

The identical resolution logic exists twice — `EmailSyncService.resolveThreadId`
(inbound) and `EmailSendService.resolveOutgoingThreadId` (outbound) —
rather than one shared method, because the two callers have a different
"what if I have no parent" answer: sync falls back to the fetched
message's own `messageId`; send falls back to `null` (meaning "let the
create call use the just-sent message's own new `messageId`," since a
freshly-sent message's ID doesn't exist yet when the thread lookup runs).

### API

| Method | Route                                 | Purpose                                                                                                               |
| ------ | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| POST   | `/email/accounts`                     | Connect a mailbox — real SMTP + IMAP handshake before anything is saved.                                              |
| GET    | `/email/accounts`                     | List the caller's own connected accounts.                                                                             |
| DELETE | `/email/accounts/:id`                 | Disconnect (soft-delete + `status: DISCONNECTED`).                                                                    |
| POST   | `/email/accounts/:id/sync`            | Manual sync — the only sync trigger that exists.                                                                      |
| POST   | `/email/accounts/:id/send`            | Send an email (optionally a reply, via `inReplyToMessageId`).                                                         |
| GET    | `/email/messages`                     | Search/filter/paginate every message (`search`, `emailAccountId`, `contactId`, `companyId`, `threadId`, `direction`). |
| GET    | `/email/messages/:id`                 | One message.                                                                                                          |
| GET    | `/email/messages/:id/thread`          | Every message sharing that message's `threadId`, oldest first.                                                        |
| GET    | `/email/contacts/:contactId/history`  | Recent messages linked to one Contact — backs the Contact page's Email History.                                       |
| GET    | `/email/companies/:companyId/history` | Same, for a Company.                                                                                                  |

No route accepts an `organizationId`/`userId` from the client — every
method takes them from `@CurrentUser()`, the same enforcement posture as
every other Controller in this codebase. No fine-grained `Email`
permission was requested by the brief, so any authenticated member may
manage their own connected mailboxes (the global `JwtAuthGuard` still
applies).

### Frontend

Four new pages under `apps/web/app/email/`:

- **`/email`** — a light landing dashboard: connected-account status at a
  glance plus a 5-message recent preview, linking to the two pages that
  do the real work.
- **`/email/accounts`** — Account settings: a `ConnectAccountForm`
  (SMTP+IMAP fields, `Switch` toggles for TLS) plus an `AccountCard` per
  connected account with Sync now / Disconnect actions and its live
  status/last-synced/last-error.
- **`/email/messages`** — the **Inbox**: search box, account/direction
  filters, the same `DataTable` + `PaginationControls` pattern as
  Contacts/Companies, a "Linked to" column showing the auto-linked
  Contact/Company chip, and a Compose button.
- **`/email/messages/[id]`** — the **Email viewer + Thread viewer**,
  combined: a thread is just an ordered list of messages (see
  Threading), so one message's page always shows its whole thread, with
  a Reply button pre-filling `ComposeDialog` from the thread's last
  message.

`ComposeDialog` (`components/email/compose-dialog.tsx`) is reused for
both "new message" (from the Inbox) and "reply" (from the Thread viewer)
— a reply is just a send with `inReplyToMessageId` and To/Subject
pre-filled, so there is no separate reply form. It's the first modal in
this codebase; see Architectural decisions below for why it's
hand-rolled rather than a new dependency.

`EmailHistoryCard` (`components/email/email-history-card.tsx`) is
embedded on both `/contacts/[id]` and `/companies/[id]`, positioned
directly above the existing `EntityTimeline` section — the brief's
"Timeline integration," implemented as visual adjacency (same Card
shell, same compact row list) rather than one merged Activity+Email feed
— see Architectural decisions for why.

### Architectural decisions

- **Two Provider interfaces, not one unified `EmailProvider`** — see
  EmailProvider architecture above.
- **`EmailAccount` is user-private, not Organization-shared** — mirrors
  Sprint 11's `Conversation` reasoning: a mailbox belongs to the person
  who owns the credentials, not the whole Organization. A different
  Organization member cannot see, sync, or send through someone else's
  connected account (`EmailAccountsRepository` scopes every query by
  both `organizationId` and `userId`).
- **Email History is a separate widget, not a merged Activity+Email
  timeline** — `EntityTimeline` reads from `GET /contacts/:id/timeline`
  (Activities only); merging emails into that single chronological feed
  would mean a backend endpoint joining and interleaving two unrelated
  tables by date, a real scope increase the brief's page/component list
  ("Email History" and "Timeline" named separately) doesn't ask for.
  Visual adjacency on the page reads as one integrated history without
  that backend complexity.
- **A hand-rolled `Dialog`, not a new Radix dependency** — no
  `@radix-ui/react-dialog` (or any Radix package) exists in this
  project; every `components/ui/*` primitive here is a plain Tailwind
  component. `components/ui/dialog.tsx` follows that same convention
  (controlled `open`/`onOpenChange`, closes on Escape or a backdrop
  click) rather than introducing the first Radix dependency for one use.
- **Email HTML bodies are never rendered as raw HTML** — see Security.
- **No compose-time attachments** — the brief lists "Attachments
  metadata" as a capability, and "Performance: no downloading attachment
  files" only makes sense for _incoming_ mail (there's nothing to
  download for an outgoing one). `SendEmailDto` has no attachment field;
  attachment metadata is populated exclusively by `ImapProvider`'s sync
  path (via `mailparser`), matching what was actually asked for without
  adding an upload surface the brief never requested.

### Security

- **Credentials never exposed** — see Encryption above.
  `EmailAccountResponseDto` structurally cannot carry a password field.
- **Emails never cross Organizations** — every repository method
  requires `organizationId` and applies it in the query itself (same
  posture as every table since Sprint 1); `EmailAccount` additionally
  scopes by `userId`.
- **No raw HTML rendering (stored-XSS prevention)** — a synced email's
  HTML body is untrusted external input from whoever sent it. The
  frontend never uses `dangerouslySetInnerHTML` on `bodyHtml`; the
  Thread viewer renders `bodyText` when present, falling back to a
  tag-stripped plain-text extraction of `bodyHtml`
  (`apps/web/lib/strip-html.ts`, mirroring the backend's own
  `buildEmailSnippet` tag-stripping) when a message has no plain-text
  part. No sanitizer library (e.g. DOMPurify) is a dependency of this
  project; adding one to support rich HTML rendering was out of scope
  for what the brief asked for.
- **Bad credentials fail fast, not silently** — `connectAccount` calls
  `SmtpProvider.verifyConnection`/`ImapProvider.verifyConnection` (real
  handshakes) before writing anything; a wrong password surfaces as
  `400 Bad Request` with the real server rejection reason (verified live
  against a real Ethereal Email test account — see Verification report).

### Performance

- **Incremental sync via IMAP UID cursor** — see Sync flow. A repeat
  sync on an already-current mailbox does zero `FETCH` calls (the
  `uidNext` short-circuit), not merely a fast empty loop.
- **Capped first sync** — 50 messages, not full mailbox history — see
  Sync flow.
- **Pagination everywhere** — `GET /email/messages` and every list
  surface follow the same `page`/`limit`/`PaginatedResult<T>` shape as
  every other list endpoint in this codebase.
- **No attachment bytes ever stored or transferred** — metadata only
  (filename/contentType/sizeBytes); see Database.
- **No background workers** — every operation (connect, sync, send)
  completes, or fails, entirely within its own HTTP request; there is no
  process running between requests that could silently fall behind or
  need monitoring.

### Interview questions

- **"Why not one `EmailProvider` interface, matching the AI provider
  pattern?"** — Because SMTP and IMAP genuinely do different jobs (send
  vs. fetch), unlike the four AI providers, which are truly
  interchangeable. See EmailProvider architecture.
- **"How does a reply chain with 5 messages end up sharing one
  `threadId`?"** — Transitively: each reply's `inReplyTo` resolves to
  its parent's already-assigned `threadId`, not to the parent's own
  `messageId` — so message 5's thread lookup walks straight to the
  root's `threadId` in one query, not a 4-hop chain. See Threading.
- **"What happens if two different sync requests race on the same
  account?"** — The `(emailAccountId, messageId)` unique constraint is
  the actual safety net (a duplicate insert fails at the database, not
  just "usually doesn't happen because the code checks first") —
  `findByAccountAndMessageId` is a pre-check for the common case, but
  the constraint is what makes correctness not depend on that check
  never racing.
- **"Why does disconnecting and reconnecting the same address work,
  when `EmailAccount` has a unique constraint on
  `(organizationId, emailAddress)` and disconnect is a soft delete?"** —
  This was a real bug caught during live verification (see
  Verification report): `findByEmailAddress` originally filtered
  `deletedAt: null`, so a reconnect after disconnect found nothing and
  attempted an `INSERT` that collided with the still-present
  soft-deleted row's unique index entry — Postgres unique constraints
  are enforced regardless of soft-delete state. The fix:
  `findByEmailAddress` no longer filters `deletedAt`, and
  `connectAccount` revives (updates + clears `deletedAt`) a found row
  instead of always inserting — see `EmailAccountsRepository`'s doc
  comment.
- **"Why is a failed send still saved as an `EmailMessage`?"** — So a
  failed attempt is visible in Email History/Inbox instead of silently
  disappearing; `EmailMessageStatus.FAILED` exists specifically for
  this, with a synthetic Message-ID since a failed SMTP transaction
  never receives a real one from the server.

### Verification report

Backend and frontend were both verified against a **real, disposable
Ethereal Email mailbox** (`nodemailer.createTestAccount()`), never
mocked — the same no-faking-verification standard every prior sprint in
this session has followed:

- Connected a real account through the UI form — a genuine SMTP `verify()`
  and IMAP `connect()`/`logout()` handshake, both succeeding.
- Sent a real email via SMTP (`POST /email/accounts/:id/send`),
  confirmed `status: SENT` with a real server-assigned Message-ID.
- Synced via real IMAP (`POST /email/accounts/:id/sync`) — the sent
  message came back through the mailbox's own INBOX (Ethereal delivers
  to itself) and was correctly deduplicated against the already-saved
  OUTBOUND row rather than inserted twice, proving the
  `(emailAccountId, messageId)` dedup path works end to end.
- Sent a message directly via `nodemailer` (bypassing this app's API
  entirely, simulating a real external sender) with a genuine text
  attachment; synced it through the real API and confirmed
  `EmailAttachment` metadata (`filename: "notes.txt"`, `contentType:
"text/plain"`, `sizeBytes: 31`) was captured with zero file bytes
  stored anywhere.
- Sent a message to an existing seeded Contact's email address and
  confirmed automatic linking (`contactId` populated, embedded `contact`
  summary correct); sent to an address whose domain matched an existing
  Company (no Contact match) and confirmed Company-only linking.
- Sent a reply with `inReplyToMessageId` set to an earlier message's
  real Message-ID and confirmed it inherited that message's `threadId`
  (`GET /email/messages/:id/thread` returned both, oldest first).
- Verified search (`?search=`), pagination, and both the Contact and
  Company page's Email History widgets via Playwright, screenshotting
  each step.
- Verified the two intended failure paths: connecting with a wrong
  password returns `400` with the real IMAP/SMTP rejection reason and
  saves nothing; disconnecting an account, then reconnecting the exact
  same address, correctly revives the same row (the bug described in
  Interview Questions above, caught and fixed during this same
  verification pass — not a pre-existing scenario that happened to work).
- `pnpm build` / `pnpm lint` / `pnpm exec tsc --noEmit` all pass clean
  for both `apps/api` and `apps/web`.

## Notifications

Sprint 14. The first feature whose entire job is to sit _across_ every
other module rather than own one — see `docs/04_ARCHITECTURE.md`'s
Services row ("moving a deal to Closed Won also creates an Activity and
**may trigger a Notification**") and its "Event-driven architecture
(internal)" note, which names "sending a Notification" as its own
worked example of a side effect that belongs on a domain-event bus, not
hard-coded into the Service that made the change. This sprint is that
example, built for real.

### Scope boundary

**In-app only** — no email, push, or SMS delivery, no digesting, no
batching. **No WebSocket, no Server-Sent Events, no polling background
worker** — a Notification row is written synchronously, inside the same
HTTP request that produced the event it describes, and the frontend
only ever learns about it on its next real fetch (page load, opening
the bell, or after taking an action). **No notification history
table** — a `Notification` is either unread, read (`readAt` set), or
deleted; there is no separate audit trail of past notification states.

### Architecture

```
Deal/Contact/Company Services ─┐
Workflows / AI Summary / AI    │   eventEmitter.emitAsync(eventName, payload)
Sales / RAG / Chat / Agent /   ├──────────────────────────────────┐
Email Services                 │                                  ▼
                                │                    NotificationDeliveryService
                                │                    (@OnEvent listeners)
                                │                                  │
                                │                    formatWorkflowTriggeredNotification()
                                │                    formatNotificationEvent()
                                │                                  │
                                │                                  ▼
                                │                    NotificationsRepository.create()
                                │
                                └─ (unchanged — these Services never import
                                   NotificationsModule; see below)

Browser ──GET /notifications────────► NotificationsController ──► NotificationsService
       ──GET /notifications/unread──►                                    │
       ──PATCH .../read─────────────►                                    ▼
       ──PATCH .../read-all─────────►                          NotificationsRepository
       ──DELETE /notifications/:id──►
```

### Notification flow (delivery)

Every notification-producing Service already does its real work first
— create the Deal, run the Workflow's actions, generate the AI summary,
sync the mailbox — and only afterward calls
`eventEmitter.emitAsync(eventName, payload)`, wrapped in a try/catch
that swallows any failure (same "automation/notification failures must
never break a real feature" rule `ContactsService.emitWorkflowEvent`
established in Sprint 10). `NotificationDeliveryService` is the only
class in this module that ever writes a `Notification` row — it listens
via `@OnEvent`, formats the row (title/body/priority/entityType/
entityId) through one of two pure formatter functions, and persists it.
A bug in formatting can never turn a successful Deal/Email/Chat action
into a failed HTTP request, because the emitting Service has already
returned its real response by the time any of this runs.

### Event integration — 16 sources, 2 event families

**Family 1 — reused, zero source changes (4 event names, 6 notification
types).** `ContactsService`/`CompaniesService`/`DealsService` already
emit `CONTACT_CREATED`/`COMPANY_CREATED`/`DEAL_CREATED`/
`DEAL_STAGE_CHANGED` over `EventEmitter2` for Sprint 10's Workflows.
`NotificationDeliveryService` simply adds its own `@OnEvent` listeners
for those exact same event names — `WorkflowsService.handleEvent` and
`NotificationDeliveryService.handleWorkflowTriggeredEvent` are two
independent listeners on the same emitted event, which `EventEmitter2`
supports natively. A `DEAL_STAGE_CHANGED` event becomes exactly one of
`DEAL_MOVED`/`DEAL_WON`/`DEAL_LOST` (the most specific label wins — a
deal moving into a Won stage produces "Deal won," never a redundant
"Deal moved" alongside it). The one schema change this family needed:
`WorkflowEventEntity` gained an optional `ownerId` field (populated by
`DealsService.buildDealEventEntity`, which already has the Deal's owner
in hand) so Deal notifications route to the Deal's **owner**, not
whoever happened to trigger the event.

**Family 2 — 10 new event names, 1 new emission call each.** Everything
Sprint 10 never needed to know about:

| Source                     | Emitting file                                                                                        | Fires                                                                                                                          |
| -------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Workflow executed / failed | `workflows/workflows.service.ts` (`handleEvent`)                                                     | Once per Workflow run — `WORKFLOW_FAILED` if any action didn't succeed, `WORKFLOW_EXECUTED` if all did                         |
| AI Summary generated       | `ai-summary/notify-summary-generated.util.ts`, called from all 5 `*SummaryService.summarize` methods | Only on `status: 'ok'` — never on `'unavailable'`                                                                              |
| AI Sales insight generated | `ai-sales/notify-sales-generated.util.ts`, called from all 5 `SalesAssistantService` methods         | Same "only on real success" rule                                                                                               |
| RAG document uploaded      | `rag/documents.service.ts` (`upload`)                                                                | After ingestion completes                                                                                                      |
| Chat conversation started  | `chat/chat.service.ts` (`sendMessage`)                                                               | Only when a NEW Conversation is created, never on a reply within an existing one                                               |
| Agent tool executed        | `agent/agent.service.ts` (`runToolAndRespond`)                                                       | Right after the tool call itself finishes — success or failure both count as "the agent executed a tool"                       |
| Email received             | `email/email-sync.service.ts` (`sync`)                                                               | Once per newly-synced INBOUND message                                                                                          |
| Email sent                 | `email/email-send.service.ts` (`send`)                                                               | Only on a real successful SMTP send (not for the `FAILED`-status branch — that failure is already visible in the Inbox itself) |
| Email sync failed          | `email/email-sync.service.ts` (`sync`, catch block)                                                  | On any IMAP fetch failure                                                                                                      |

The two "generated" sources needed one small, mechanical, additive
change: `AiSummaryController`/`AiSalesController` now pass
`user.userId` through to their Services (previously only
`organizationId` was threaded through — there was no notification
recipient concept before this sprint). This never touches `AiService`,
`ModelRouterService`, any `AIProvider`, or the prompt/generation
pipeline itself — see [AI architecture unchanged](#ai-architecture)
below.

### Recipient resolution

Every `Notification` targets exactly one `userId`. Since this schema
has no "assigned to" / team-routing concept yet, each source resolves a
recipient from data it already has in hand:

| Source                                         | Recipient                                                                                                |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Deal created / moved / won / lost              | The Deal's **owner** (`ownerId`), falling back to whoever triggered the event if somehow absent          |
| Company created, Contact created               | Whoever created the record                                                                               |
| Workflow executed / failed                     | The Workflow's author (`createdById`)                                                                    |
| AI Summary / AI Sales generated                | Whoever requested the generation                                                                         |
| RAG document uploaded                          | Whoever uploaded it                                                                                      |
| Chat conversation started, Agent tool executed | The Conversation's owner (same user, by construction — a Conversation is already private, see Sprint 11) |
| Email received / sent / sync failed            | The connected `EmailAccount`'s owner                                                                     |

### Database

One new table, `prisma/schema.prisma`:

- **`Notification`** — `organizationId`, `userId`, `title`, `body`,
  `type` (16-value enum), `priority` (`LOW`/`MEDIUM`/`HIGH`/`URGENT` —
  reuses `DealPriority`'s exact vocabulary), `entityType`/`entityId`
  (untyped polymorphic reference — same pattern `docs/02_DATABASE.md`
  describes for Audit Logs, and the one `AiService.generateSummary`
  already uses for its own `entityType` parameter — no FK, since a
  Notification can point at a Deal, a Document, or an EmailMessage, and
  one FK column per possible target would mean a new migration for
  every future source), `readAt` (nullable — `null` = unread), `metadata`
  (`Json?`, currently unused by any formatter but reserved), `createdAt`.
  Deliberately **no `updatedAt`** — `readAt` already captures the one
  mutation a Notification ever undergoes, same "exact field list the
  brief specifies, no more" discipline as Sprint 11's
  `ConversationMessage`. **No soft delete** — `DELETE /notifications/:id`
  is a real removal, per the brief's "No notification history table."
  Four composite indexes, all `(organizationId, userId, …)`-first
  (`readAt, createdAt` / `createdAt` / `type` / `priority`) match this
  sprint's actual query shapes — the unread badge, the general feed, and
  the two filters.

### API

| Method | Route                     | Purpose                                                                                                                            |
| ------ | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/notifications`          | Search/filter (`search`, `type`, `priority`, `isRead`) + paginate every notification.                                              |
| GET    | `/notifications/unread`   | Identical shape, `isRead` forced to `false` server-side — backs the bell.                                                          |
| PATCH  | `/notifications/:id/read` | Mark one read.                                                                                                                     |
| PATCH  | `/notifications/read-all` | Mark every currently-unread notification read; returns `{ markedCount }`. Never re-stamps an already-read notification's `readAt`. |
| DELETE | `/notifications/:id`      | Real delete.                                                                                                                       |

No route accepts `organizationId`/`userId` from the client — every
method takes both from `@CurrentUser()`. No fine-grained `Notification`
permission: a Notification is exactly as user-private as an
`EmailAccount`/`Conversation` (Sprints 11/13), so any authenticated
member manages only their own — there is no "notifications belonging to
someone else" surface to permission-gate in the first place.

### Frontend

- **`NotificationBell`** (`components/notifications/notification-bell.tsx`)
  — lives in `AppShell`'s header, visible on every authenticated page
  (the brief's "appear globally" requirement). Fetches
  `GET /notifications/unread` on mount, on opening the dropdown, and
  after any mark-read/mark-all-read action — never on an interval. The
  unread-count badge is a plain rendering of the last fetch's
  `meta.total`, capped at "9+".
- **`/notifications`** (`app/notifications/page.tsx`) — the real
  search/filter/manage surface: search box, type filter, priority
  filter, read/unread filter, the same `DataTable` + `PaginationControls`
  pattern as every other list page in this codebase, Mark read/Delete
  per row, Mark all read.
- **`lib/notification-link.ts`** — maps a Notification's
  `entityType`/`entityId` to a frontend route where one exists
  (`contact`/`company`/`deal`/`pipeline`/`activity`/`document`/
  `emailMessage`); returns `null` for entity types with no per-record
  page (`workflow`, `emailAccount`, `conversation`), which both the bell
  and the list page render as a non-clickable row rather than a dead link.

### Architectural decisions

- **Built on the existing `EventEmitter2` bus, not a new mechanism** —
  the single biggest reason 6 of 16 sources needed zero changes to their
  Services. See Event integration above.
- **Two event families, not one force-fit vocabulary** — reusing
  `WorkflowEventPayload`/`WorkflowEventEntity` for the 4 CRM-entity
  events (they already fit); a new, minimal `NotificationEventPayload`
  for the 10 sources that don't share that CRM-shaped context (a Chat
  or RAG event has nothing resembling a `dealId`/`stageName`). Same
  "don't force an ill-fitting shared shape" judgment call as Sprint
  13's `EmailSendProvider`/`EmailFetchProvider` split.
- **Formatting lives in `NotificationDeliveryService`, not in the
  emitting Services** — every emitting Service sends the minimum raw
  data (an id, a name, a count); exactly one place (`notification-
formatter.util.ts`) knows what English sentence corresponds to each
  `NotificationType`. Changing notification copy never means touching
  nine different modules.
- **Recipient is resolved by the emitting Service, never re-derived by
  the listener** — `NotificationDeliveryService` trusts the `userId` on
  the payload; it never re-fetches a Deal to find its owner. This is
  what keeps `NotificationsModule` free of any dependency on
  `DealsModule`/`ChatModule`/`EmailModule`/etc. (see Database and API
  above — the module's `providers` list has no other feature module in
  it at all).
- **A failed Workflow action still produces a notification** —
  `WORKFLOW_FAILED`, not silence — matching the same "a failure is
  still worth surfacing" posture Sprint 13 applied to a failed email
  send (`EmailMessageStatus.FAILED`).

### Performance considerations

- **Indexed unread queries** — `(organizationId, userId, readAt,
createdAt)` lets both the bell's unread fetch and the list page's
  unread filter hit one composite index, never a full table scan.
- **No unnecessary joins** — `Notification` carries no relation the API
  ever needs to `include`; every response is a flat row shaped directly
  by `NotificationResponseDto`.
- **`markAllRead` is one `updateMany`**, not N individual `UPDATE`
  statements — and its `WHERE readAt IS NULL` clause means it only ever
  touches rows that actually need touching.
- **No background workers, no polling** — see Scope boundary. The
  bell's badge count is exactly as fresh as its last real fetch, by
  design, not by omission.

### Security considerations

- **Organization AND user isolation** — every repository method
  requires both `organizationId` and `userId`, applied in the query
  itself (verified live — see Verification report).
- **Metadata never leaks tenant information** — `metadata` is populated
  exclusively by `notification-formatter.util.ts`, which only ever
  receives the minimal `context` object the emitting Service
  constructed (a name, a count, an address) — never a raw Prisma entity,
  never another Organization's data, by construction, not by convention.
- **No fine-grained permission needed** — see API above; ownership
  scoping (`organizationId` + `userId` together) is the actual
  enforcement boundary, identical to `EmailAccount`/`Conversation`.

### Interview questions

- **"Why didn't adding Notifications require touching
  `ContactsService`/`CompaniesService`/`DealsService`?"** — Because they
  already emit `CONTACT_CREATED`/`COMPANY_CREATED`/`DEAL_CREATED`/
  `DEAL_STAGE_CHANGED` over `EventEmitter2` for Sprint 10's Workflows.
  `NotificationDeliveryService` just adds a second listener on the same
  events — `EventEmitter2` supports multiple independent listeners per
  event name natively. See Event integration.
- **"Why is there no single unified event shape for all 16 sources?"**
  — Because a Chat-started event and a Deal-created event don't share
  meaningful structure; forcing both into one interface would mean most
  fields are `undefined` for any given event. See Architectural
  decisions.
- **"How does a Deal notification reach the Deal's owner instead of
  whoever moved it?"** — `WorkflowEventEntity` gained an optional
  `ownerId` field, populated by `DealsService.buildDealEventEntity`
  (which already has the full Deal, owner included, in scope). See
  Event integration.
- **"Why does `AI_SALES_GENERATED` fire for `getFollowUpEmail` too, not
  just the four deal-scoped methods?"** — All five `SalesAssistantService`
  methods share the same `notifySalesInsightGenerated` helper; the
  brief names "AI Sales Assistant generated" as one source, not five.
- **"What happens if `NotificationDeliveryService` throws while
  formatting?"** — Nothing visible to the user — every listener method
  wraps its body in try/catch and only logs, mirroring
  `WorkflowsService.handleEvent`'s exact posture from Sprint 10. The
  Deal/Email/Chat action that triggered the event has already succeeded
  and already returned its own response by the time this runs.

### Verification report

Every one of the 16 notification sources was triggered for **real**,
not mocked, and confirmed to produce the correct `Notification` row:

- Created a real Contact and Company → `CONTACT_CREATED`/`COMPANY_CREATED`.
- Created a real Deal, then moved it into a `isWon` stage → `DEAL_CREATED`
  then `DEAL_WON` (never a redundant `DEAL_MOVED` alongside it).
- Generated a real Ollama-backed AI Contact Summary (`status: 'ok'`) →
  `AI_SUMMARY_GENERATED`; generated a real AI Sales "Next Best Action" →
  `AI_SALES_GENERATED`. (Along the way, hit a genuine local-Ollama
  memory-allocation failure mid-session — confirmed the notification
  correctly did NOT fire on `status: 'unavailable'`, then freed memory,
  retried for real, and confirmed it firing on the actual success.)
- Uploaded a real `.txt` document to the knowledge base →
  `RAG_DOCUMENT_UPLOADED`.
- Sent a real chat message with no `conversationId` →
  `CHAT_CONVERSATION_STARTED`; confirmed a reply in the same conversation
  does NOT fire it again.
- Sent a message that triggered the `find_contact` tool via
  `POST /agent/decide` → `AGENT_TOOL_EXECUTED`.
- Created a real Workflow with a `CREATE_ACTIVITY` action and triggered
  it via a real Contact creation → `WORKFLOW_EXECUTED`; separately
  observed a pre-existing `GENERATE_AI_NEXT_ACTION` workflow genuinely
  fail (during the same Ollama memory pressure above) →
  `WORKFLOW_FAILED` — an organic, unplanned confirmation of the failure
  path.
- Connected a real Ethereal Email test account, sent a real message
  (`EMAIL_SENT`), sent a second message directly via `nodemailer`
  bypassing this app's API entirely (simulating a genuine external
  sender) and synced it (`EMAIL_RECEIVED`), then corrupted the stored
  IMAP password (validly re-encrypted, but wrong) and synced again to
  produce a real IMAP authentication failure (`EMAIL_SYNC_FAILED`).
- Verified the full read lifecycle: unread count decremented on
  `PATCH .../read`, `PATCH .../read-all` marked all remaining unread
  rows and returned the correct `markedCount`, unread count reached
  zero, `DELETE` removed a row for real (subsequent `PATCH .../read` on
  the deleted id correctly 404s).
- Verified tenant isolation live: registered a second Organization/User,
  confirmed `GET /notifications` returns an empty list for them, and
  confirmed attempting to mark the first Organization's notification as
  read returns `404` (never leaks existence across tenants).
- Verified the frontend end-to-end via Playwright: bell badge count,
  dropdown preview, "View all notifications," type filter, search,
  "Mark all read" clearing both the list and the badge, and delete —
  screenshotted at every step.
- `pnpm build` / `pnpm lint` / `pnpm exec tsc --noEmit` all pass clean,
  repo-wide, for every app and package.

## Lead Management

Sprint 15. Lead scoring (AI-optional, gracefully degrading), conversion
tracking, and source attribution — layered entirely on top of the
`Contact` entity every prior sprint already built, not a new domain
object.

### Scope boundary

**No new Leads table.** A "lead" is a `Contact` with `status: LEAD` —
two new nullable columns (`leadScore`, `convertedAt`) are the entire
schema footprint. **No new permissions** — `contact:read`/
`contact:write` exist as seeded keys, but (matching every other domain
controller in this codebase — see Architectural decisions below) no
REST controller here enforces a permission decorator either. **AI is
optional** — every score comes from either a real model call or a
deterministic, always-available rule-based algorithm; neither path can
block Contact CRUD or list operations.

### Architecture

```
GET /leads, GET /leads/:id, PATCH /leads/:id/score,
POST /leads/:id/convert
        │
        ▼
LeadsController ──► LeadsService ──► LeadsRepository ──► contacts table
                        │                                  (status: LEAD)
                        ├──► DealsService.update()  (primaryContactId, on convert)
                        ├──► scoreLeadWithRules()   (formatting/, pure function)
                        └──► eventEmitter.emitAsync('LEAD_CONVERTED', …)
                                       │
                                       ▼
                        NotificationDeliveryService (Sprint 14 — unmodified,
                                       just one more @OnEvent line)

GET /ai/leads/:id/score
        │
        ▼
LeadsService.getAiScore() ──► AiService.generateLeadScore()
                                       │
                                       ▼
                        PromptRegistry → PromptBuilder → ModelRouter → Provider
                        (the exact same chain generateSummary/generateRecommendation use)
```

### Lead scoring flow

Two independent paths, never silently substituted for each other:

1. **AI path — `GET /ai/leads/:id/score`.** `LeadsService.getAiScore`
   gathers real context (the Contact, its Company name, recent
   Activity count via `ActivitiesService.getContactTimeline`) and calls
   `AiService.generateLeadScore`, which — like every other `generate*`
   method on `AiService` — routes through the shared
   `generateStructured` helper: PromptRegistry → PromptBuilder →
   ModelRouter → Provider → `parseAiLeadScoreContent` (validates and
   clamps the model's `{score, reason}` JSON). On any failure
   (unconfigured provider, timeout, malformed output) this returns
   `{status: 'unavailable', message: 'Lead scoring unavailable.'}` —
   never a fallback substitution, never a 500 — the identical contract
   `AiSummaryController`/`AiSalesController` already established.
   **Never persists** — the caller must `PATCH /leads/:id/score` to
   keep a score it likes.
2. **Rule-based path — `scoreLeadWithRules`.** A pure, in-process
   function with zero external dependencies (see
   `leads/formatting/lead-score-formatter.util.ts`) that can never
   fail: is a lead (+20), referral source (+30), created within 7 days
   (+20), has both email and phone (+15), tagged VIP (+15) — 100 max.
   Runs automatically, exactly once, inside `POST /leads/:id/convert`
   — **only** when a lead reaches conversion with no score at all
   (never AI-scored, never manually set); an existing score is never
   overwritten. See Architectural decisions for why this, not
   `GET /ai/leads/:id/score`, is where the rule-based algorithm
   actually executes by default.

`PATCH /leads/:id/score` is the one and only place a score is ever
persisted outside that automatic conversion-time backfill — whether
the number in the request body came from the AI endpoint's preview or
was typed in by a human.

### API summary

| Method | Route                 | Notes                                                                                                                                                                                                                             |
| ------ | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/leads`              | Paginated, `search`/`status`/`source`/`scoreMin`/`scoreMax` filters, sortable by `leadScore` (default, descending)/`createdAt`/`name`. Defaults to `status: LEAD`.                                                                |
| GET    | `/leads/:id`          | 404 if not found, wrong Organization, **or** `status` isn't `LEAD`.                                                                                                                                                               |
| PATCH  | `/leads/:id/score`    | Body `{score: 0-100}`. Manual set — never re-triggers AI.                                                                                                                                                                         |
| POST   | `/leads/:id/convert`  | Body `{dealId?: string}`. `LEAD` → `ACTIVE`, `convertedAt` set, optional Deal link via `DealsService.update` (never a second write path for Deal data), `LEAD_CONVERTED` emitted, one-time rule-based score backfill if unscored. |
| GET    | `/ai/leads/:id/score` | AI attempt only — see Lead scoring flow. Rate-limited (20/min), same posture as `GET /ai/summaries/*`.                                                                                                                            |

### Frontend overview

- **`/leads`** (`app/leads/page.tsx`) — search, source filter,
  score-range filter, sortable columns (score-color-coded: red <34,
  amber <67, green ≥67), checkbox column + bulk "Convert selected"
  (loops `POST /leads/:id/convert` once per selection — no bulk
  endpoint exists, see API summary), row click → `/contacts/:id`.
- **`LeadScoringCard`** (`components/leads/lead-scoring-card.tsx`) —
  embedded on `/contacts/:id` when `status === 'LEAD'`. Click-to-
  generate (never fetch-on-mount, same "don't fire an unrequested AI
  call" posture as Sprint 8's `AiAssistantCard`), a manual score input,
  and Save — the one write path for `Contact.leadScore` from the UI.
- **`ConvertLeadModal`** (`components/leads/convert-lead-modal.tsx`) —
  built on Sprint 13's hand-rolled `Dialog`. Shows the lead's name,
  email, Company, and current score; an optional searchable Deal
  picker (the Organization's open Deals, fetched once on open); Confirm
  calls `POST /leads/:id/convert`.
- Contact detail page (`app/contacts/[id]/page.tsx`): a "Convert to
  Active" button and both components above appear only when
  `contact.status === 'LEAD'`.

### Architectural decisions

- **No new Leads table** — the brief's own hard constraint, and a
  natural fit: every field a lead needs (name, email, source, tags,
  Company) already exists on `Contact`; only `leadScore`/`convertedAt`
  were new.
- **A second Repository over the same `contacts` table
  (`LeadsRepository`), not a reuse of `ContactsRepository`** — a
  deliberate, bounded exception to "one Repository per table"
  (`ContactsModule` exports only `ContactsService`, never
  `ContactsRepository`, specifically to preserve that rule across
  module boundaries — see its own class comment). Lead list/filter/sort
  concerns (score-range filtering, score-descending default sort) are
  genuinely different from `ContactsRepository`'s general-purpose query
  surface and would otherwise leak lead-only fields into
  `ContactFilters`/`ContactSort` for every caller that has nothing to
  do with lead scoring. Mutations stay narrow (`leadScore` alone,
  `status`+`convertedAt` alone) — never a full Contact update; tags,
  Company, notes, etc. still only ever go through `ContactsService`.
- **`GET /ai/leads/:id/score` never falls back to rule-based
  internally** — the brief's own checklist asks for both "returns
  `unavailable`" and "rule-based fallback is calculated" as two
  separate, observable behaviors, which can't both be true of one
  endpoint call in the same instant. Resolved by keeping the AI
  endpoint's contract identical to every other `GET /ai/*` route in
  this codebase (`status: 'ok' | 'unavailable'`, zero silent
  substitution) and giving the rule-based algorithm its own real,
  independently-testable trigger instead: the automatic backfill inside
  `POST /leads/:id/convert`. This was a genuine ambiguity in the
  brief, not an oversight — documented here rather than silently
  picked.
- **Deal linking reuses `DealsService.update`, never a second write
  path** — `POST /leads/:id/convert` calls the exact same method
  `PATCH /deals/:id` already uses (tag handling, `DEAL_UPDATED`
  emission, and existence/ownership checks all included for free).
- **`LEAD_CONVERTED` proves Sprint 14's extension point** — added as
  an 11th (now 17th counting the 6 reused CRM events) notification
  source with zero changes to `NotificationDeliveryService`'s
  structure, just one more `@OnEvent` line and one more `switch` case
  in the formatter — exactly the "adding a new notification source is
  additive" promise Sprint 14's README made.
- **No new "Developer Mode" AI configuration surface** — none exists
  yet anywhere in this codebase (Settings only has the Sprint 6 AI
  Status page). Lead scoring's AI-optionality is delivered through the
  same env-driven `AI_PROVIDER`/`AiConfigService.isProviderConfigured`
  mechanism every other AI feature already uses, rather than inventing
  a bespoke per-feature toggle that would be the first of its kind.

### Performance considerations

- **Two composite indexes**, both `(organizationId, status, …)`-first
  matching every other index on `contacts`: `leadScore DESC` (the
  default list sort) and `convertedAt DESC` (conversion history).
- **No N+1** — `LeadsRepository`'s Prisma `include` (Company, Tags)
  matches `ContactsRepository`'s exact shape; list and detail queries
  fetch relations in the same round trip as the base row.
- **Rule-based scoring is O(1) and has zero I/O** — no risk of a slow
  or failing external call blocking a Contact write.
- **Bulk convert is N sequential requests, not a bulk endpoint** — a
  deliberate simplification (see API summary); acceptable at the
  brief's "select a handful, convert" scale, called out here rather
  than silently implied to be a single atomic operation.

### Security considerations

- **Organization scoping at the Repository layer** — every
  `LeadsRepository` method requires `organizationId` and applies it in
  the WHERE clause itself; verified live with a second registered
  Organization (empty list, `404` — never `403` — on cross-org
  fetch/convert).
- **AI failures never expose internals** — `getAiScore` returns the
  same generic `'Lead scoring unavailable.'` message regardless of the
  underlying cause (unconfigured provider, timeout, malformed output);
  the real reason is logged server-side only, matching every other AI
  feature's `describeFailure` posture.
- **No new permission surface to get wrong** — Lead routes inherit the
  same "any authenticated Organization member" posture Contacts,
  Companies, Activities, and Email already have; no new
  `@RequirePermissions()` was added or needed.

### Interview questions

- **"How does the rule-based lead scoring algorithm work? What signals
  does it weight?"** — Five additive, independently-explainable
  signals (is a lead +20, referral source +30, created within 7 days
  +20, email and phone both present +15, tagged VIP +15), capped at 100. See `scoreLeadWithRules`.
- **"Why is `GET /ai/leads/:id/score` separate from `PATCH
/leads/:id/score`?"** — A preview/persist split, identical in spirit
  to Sprint 7's summaries: generation never has side effects; only an
  explicit write persists anything. See Lead scoring flow.
- **"How does AI graceful degradation work when the provider is down?
  What does the user see?"** — `status: 'unavailable'` and a generic
  message, exactly like every other AI feature in this app — never a
  500, never a silent fallback inside that same call. See Architectural
  decisions for why the rule-based path lives elsewhere instead.
- **"What's the difference between a Lead and an Active Contact? Can a
  Contact be both?"** — Only `status`. A Contact is a Lead while
  `status === 'LEAD'`; conversion flips it to `ACTIVE`. Never both at
  once, but `leadScore`/`convertedAt` persist afterward as history.
- **"How do you ensure a user can't score or convert a lead from
  another Organization?"** — `LeadsRepository.findLead` filters by
  `organizationId` in the query itself; `LeadsService` 404s (never
  403s) before any mutation runs. Verified live with a second
  Organization.
- **"What happens to a lead's score if it's converted to Active? Does
  it persist?"** — Yes — `leadScore` is never cleared on conversion; a
  converted Contact keeps its final score as a historical record.
- **"How do you prevent duplicate lead scores if scoring becomes
  asynchronous in Sprint 20?"** — Not applicable yet (everything here
  is synchronous, per this sprint's own constraint), but the answer
  the current design sets up: `PATCH /leads/:id/score` is the single
  write path, so a future async scorer would still have to go through
  it, not write `leadScore` directly.
- **"What event is emitted when a lead is converted, and which modules
  subscribe to it?"** — `LEAD_CONVERTED`, over the same `EventEmitter2`
  bus Sprint 14 built; `NotificationDeliveryService` is the only
  current subscriber.

### Verification report

Every checklist item verified against real data, not mocked:

- Created a real Contact with `status: LEAD` → confirmed it in
  `GET /leads` with `leadScore: null`.
- Called `GET /ai/leads/:id/score` for real (a genuine Ollama call,
  `qwen3:4b`) → `status: 'ok'` with a real score and reason; confirmed
  `GET /leads/:id` still showed `leadScore: null` afterward (the AI
  route never persists).
- `PATCH /leads/:id/score` with `75` → persisted; confirmed via
  `GET /leads/:id`.
- `POST /leads/:id/convert` (no Deal) → `status: ACTIVE`,
  `convertedAt` set, existing score (`75`) preserved untouched, and the
  Contact correctly 404s from `GET /leads/:id` afterward (no longer
  `status: LEAD`).
- Confirmed `LEAD_CONVERTED` produced a real `Notification` row via
  `GET /notifications?type=LEAD_CONVERTED`.
- Created a second, never-scored lead and converted it immediately →
  confirmed the automatic rule-based backfill fired for real
  (`leadScore: 100`, matching the exact weighted sum for a
  referral-sourced, recently-created, fully-contactable, VIP-tagged
  lead).
- Created a third lead, created a real Deal, and converted with
  `dealId` set → confirmed the Deal's `primaryContactId` was updated to
  the converted Contact via `GET /deals/:id`.
- Verified tenant isolation live: registered a second Organization,
  confirmed `GET /leads` returns empty for it, and confirmed both
  `GET /leads/:id` and `POST /leads/:id/convert` against the first
  Organization's lead return `404` (never leaks existence).
- Verified the frontend end-to-end via Playwright: created a lead
  through the UI, confirmed `LeadScoringCard` and the "Convert to
  Active" button appear only for a `LEAD`-status Contact, confirmed the
  new lead in `/leads`, saved a manual score and watched the badge
  update, confirmed the score appears in the `/leads` list, opened
  `ConvertLeadModal` and confirmed it showed the right name/score,
  converted, confirmed the Contact page flipped to `ACTIVE`, and
  confirmed the resulting `LEAD_CONVERTED` notification appeared on
  `/notifications` — screenshotted at every step.
- `pnpm build` / `pnpm lint` / `pnpm exec tsc --noEmit` all pass clean,
  repo-wide, for every app and package.

## Import / Export

Sprint 16. Transactional CSV/JSON import with reusable field mappings,
plus CSV/JSON export — for migrating off another CRM, bulk-loading test
data, or exporting for backup/GDPR portability.

### Scope boundary

**Transactional, synchronous, no background workers** — an import
either creates every valid row or none at all, inside one HTTP request.
**No parallel validation** — every row is validated against the exact
same `CreateContactDto`/`CreateCompanyDto`/`CreateDealDto` classes
`POST /contacts`/`/companies`/`/deals` validate against. **No new
permissions** — `contact:write`/`company:write`/`deal:write` exist as
seeded keys, but (matching every other domain controller in this
codebase) this app has never enforced a permission decorator on a REST
route; Import/Export inherits that same posture. **Forward-compatible
with Sprint 17's custom fields** — see Architectural decisions.

### Architecture

```
POST /import/preview, POST /import/execute
        │ multipart/form-data: file + entityType + fieldMapping (+ Deal defaults)
        ▼
ImportExportController ──► ImportService
                               │
                               ├─► parseCsv / parseJson          (utils/)
                               ├─► mapFields → normalizeRow       (utils/)
                               ├─► *ImportValidator.validate()    (validators/)
                               │     └─► validateAgainstDto()      (the exact
                               │           CreateContactDto/CreateCompanyDto/
                               │           CreateDealDto class-validator run)
                               │
                               │  preview/dry-run stops here — nothing written
                               │
                               └─► prisma.$transaction(async (tx) => {
                                     for each valid row:
                                       ContactsService/CompaniesService/
                                       DealsService.create(..., {
                                         client: tx, emitEvents: false,
                                       })
                                   })
                               └─► DataImportRepository.create()   (audit row,
                                     written whether the import succeeded
                                     or was rolled back)

POST /export
        ▼
ImportExportController ──► ExportService ──► ContactsService/CompaniesService/
                                              DealsService.findAll()  (same
                                              query the list pages use)
```

### Import flow

1. **Upload** — a `.csv` or `.json` file, validated by extension (never
   client-declared MIME type — same posture as Sprint 9's
   `DocumentsService`), max 10MB.
2. **Field mapping** — `{"First Name": "firstName", ...}`, built in the
   wizard's UI or supplied directly. A `companyId`/`primaryContactId`
   cell that isn't a UUID is resolved as a free-text Company name /
   Contact email respectively (`CompaniesService.findIdByName`,
   `ContactsService.findIdByEmailAddress`) — never a fuzzy match, never
   silently invented.
3. **Normalize** — `normalizeRow` coerces CSV strings into the types
   `CreateXDto` expects (numbers, comma-separated tag lists,
   `snake case` → `SCREAMING_SNAKE_CASE` for enum-shaped columns);
   deliberately leaves dates untouched so `@IsISO8601` is the one source
   of truth for "is this a valid date."
4. **Validate** — every row runs through `validateAgainstDto`, which
   mirrors `main.ts`'s global `ValidationPipe` exactly (`whitelist`,
   `forbidNonWhitelisted`, `enableImplicitConversion`) — an imported row
   is rejected for an unmapped/unknown field the same way a malformed
   API request body would be.
5. **Preview (dry-run)** — `POST /import/preview` returns
   `{valid, invalid, preview (first 10 rows), errors}` and writes
   nothing — verified live (see Verification report) by confirming zero
   new Contacts existed after a preview call.
6. **Execute** — `POST /import/execute` re-runs the exact same
   validation, and ONLY if every row passed, opens one
   `prisma.$transaction()` and calls
   `ContactsService`/`CompaniesService`/`DealsService.create()` once per
   row inside it. A `DataImport` audit row is written either way
   (`SUCCESS` with a real `recordCount`, or `FAILED` with
   `errorsSummary`/`errorsDetail`).

### Deal imports — the "trickier" one

A Deal's `pipelineId`/`stageId` are required, and a CSV essentially
never carries valid UUIDs for either. This sprint's resolution: the
import request supplies one `defaultPipelineId`/`defaultStageId` pair
(chosen once, in the wizard), applied to every row that doesn't map a
valid pair of its own — there is deliberately no per-row "Stage Name"
resolution this sprint. `companyId`/`primaryContactId` get the same
name/email lookup treatment `ContactImportValidator` uses.

### API summary

| Method | Route                  | Notes                                                                                                                                                                                                                                                 |
| ------ | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/import/preview`      | Dry-run — validates, never writes.                                                                                                                                                                                                                    |
| POST   | `/import/execute`      | Transactional — all valid rows or none; writes a `DataImport` audit row either way.                                                                                                                                                                   |
| GET    | `/import/history`      | Paginated audit trail, `status`/`entityType` filters. Each row already carries its own `errorsDetail` — no separate detail route exists.                                                                                                              |
| POST   | `/import/mappings`     | Save a reusable `{name, entityType, mapping}`. `409` on a duplicate name for that entityType.                                                                                                                                                         |
| GET    | `/import/mappings`     | List saved mappings, optional `entityType` filter.                                                                                                                                                                                                    |
| DELETE | `/import/mappings/:id` | `404` (not `403`) for a foreign or nonexistent mapping.                                                                                                                                                                                               |
| POST   | `/export`              | JSON body (`entityType`, `format`, `filters?`), file download response. A POST rather than the brief's literal "Query:" wording — `filters` is a real nested object, and Export has no file upload forcing `multipart/form-data` the way Import does. |

### Frontend overview

`/admin/import-export` — four tabs, no dedicated `Tabs` UI primitive
(none exists in this codebase; a plain button group + local state is
the hand-rolled equivalent, same posture as Sprint 13's `Dialog`):

- **Import** — `ImportWizard`, the brief's exact 5 steps. Column names
  for step 2 are read client-side from the file's first line/JSON keys
  (`extractFileColumns`) purely to populate the mapping UI — the
  authoritative parse still happens server-side on every API call.
- **Export** — `ExportPanel`, a plain in-tab form (not a second modal —
  the tab itself is already the "opened" surface). `downloadExport`
  triggers a real browser file-save via a Blob URL.
- **History** — `ImportHistoryTable`, click a row to expand its
  `errorsDetail`/`errorsSummary`/field mapping inline (no separate
  detail endpoint needed — see API summary).
- **Field Mappings** — `FieldMappingsPanel`, list/delete saved
  mappings, plus a raw-JSON create form for a source system you already
  know the columns for without running an import first (the _guided_
  way to save one is inline, at the end of a successful preview in the
  wizard itself).

### Architectural decisions

- **Validation reuses the real DTOs, not a parallel schema** —
  `validateAgainstDto` runs `plainToInstance` + `validate` against
  `CreateContactDto`/`CreateCompanyDto`/`CreateDealDto` directly, with
  the same options `main.ts`'s global `ValidationPipe` uses. A future
  change to one of those DTOs (a new required field, a stricter format)
  automatically tightens import validation too — there is no second
  place to remember to update.
- **Writes reuse the real Services, extended with an optional
  transaction client** — `ContactsService.create`/
  `CompaniesService.create`/`DealsService.create` each gained an
  `options?: {client?, emitEvents?}` parameter (Sprint 16), threaded
  through to every Repository call they already make (dedup checks, tag
  resolution, the insert itself). `ImportExecutorService` is what calls
  `create()` many times inside one shared `prisma.$transaction()` — the
  same dedup-checking, tag-handling code path `POST /contacts` uses,
  just made transaction-aware. `emitEvents: false` is the other half of
  that same option: a 100-row import doesn't fire 100
  `CONTACT_CREATED` events (and therefore 100 Notifications and 100
  Workflow runs) — every other caller of `create()` is unaffected by
  either option (both default to the pre-Sprint-16 behavior).
- **A second Repository-adjacent lookup, not a new Repository per
  table** — `CompaniesRepository.findByName`/`CompaniesService.
findIdByName` are small, additive methods on the modules that already
  own Company data — reusing Sprint 13's `findIdByDomain`/Sprint 15's
  `findIdByEmailAddress` precedent for "a narrow, cross-module-safe
  lookup wrapper," not a parallel data-access path.
  `ContactsService.findIdByEmailAddress` already existed from Sprint 13
  and needed no changes.
- **`GET /export` is a `POST`** — the brief's own literal wording says
  "Query:", but `filters` is a real nested object
  (`{search, status, createdFrom, createdTo}`), and every other multi-
  field, non-file request in this codebase already takes a JSON body,
  not a flattened query string. Documented here rather than silently
  deviating.
- **Forward-compatible with Sprint 17's custom fields, on purpose** —
  `normalizeRow`'s per-entityType field lists and `validateAgainstDto`'s
  generic `dtoClass` parameter are both extension points a future
  custom-fields DTO can plug into without a redesign; this sprint adds
  no placeholder column or speculative schema for fields that don't
  exist yet (see docs/02_DATABASE.md's "don't build for hypothetical
  future requirements" — Sprint 17 will extend, not this one guess).

### Performance considerations

- **One `prisma.$transaction()` per import, not one per row** — 1000
  `create()` calls share a single database transaction; Prisma's
  default 5s interactive-transaction timeout is raised to 60s for this
  specific call (`IMPORT_TRANSACTION_TIMEOUT_MS`) since real work
  (dedup reads, tag get-or-create, the insert) happens per row.
- **Export pages through the exact same `findAll()` the list UI
  uses**, 500 rows at a time, rather than one unbounded query — real
  pagination round trips, not an in-memory dump of the whole table.
- **`createdFrom`/`createdTo` filter in-memory, after fetching** — a
  deliberate, documented trade-off (see `ExportService`'s class
  comment) rather than adding a fourth Repository filter dimension
  three Repositories didn't otherwise need for one occasional,
  admin-triggered feature.
- **Indexes**: `@@index([organizationId, createdAt])` and
  `@@index([organizationId, status])` on `DataImport` match its two
  real query shapes — the history feed and the status filter.

### Security considerations

- **Organization scoping everywhere** — every `DataImportRepository`/
  `FieldMappingRepository` method requires `organizationId`; verified
  live with a second registered Organization (empty history, empty
  mappings list, `404` — not `403` — on a cross-org mapping delete or a
  cross-org export).
- **Files never touch disk** — `memoryStorage()`, same as Sprint 9's
  document uploads; nothing is written anywhere the process doesn't
  already control.
- **Sensitive data in exports** — an export is exactly as sensitive as
  the underlying Contact/Company/Deal data already is; it inherits the
  same Organization scoping and carries no field the API doesn't
  already return elsewhere. No credential, password, or encrypted
  value (e.g. Sprint 13's email credentials) is ever part of any
  export.
- **`Content-Disposition` needed an explicit CORS exposure** — caught
  via a real Playwright download, not by inspection: a browser hides
  every response header from JS on a cross-origin fetch except a small
  safelisted set, and `Content-Disposition` isn't in it by default.
  Fixed with `exposedHeaders: ['Content-Disposition']` in `main.ts`'s
  CORS config — the export file's _body_ was never blocked, only the
  real filename was silently falling back to a generic one before this
  fix.

### Interview questions

- **"Why transactional import instead of partial success?"** — Any
  partial state is ambiguous to recover from (which rows already
  exist? which do I re-upload?). Validating every row up front, then
  writing all-or-nothing inside one transaction, means a failed import
  is always safe to just fix and re-run from scratch.
- **"How do you validate imported data against the same rules as REST
  API input?"** — `validateAgainstDto` runs the literal
  `CreateContactDto`/`CreateCompanyDto`/`CreateDealDto` classes through
  `class-transformer`/`class-validator` with the same options
  `main.ts`'s global pipe uses — not a hand-written parallel schema.
- **"What happens if row 42 has an invalid email? How is that reported
  to the user?"** — `{rowNumber: 42, field: "email", reason: "Email
must be a valid email address."}` in the response's `errors` array
  (preview) or the `DataImport.errorsDetail` audit column (execute);
  nothing is created.
- **"Why store field mappings separately?"** — A fork migrating from
  the same source system repeatedly (HubSpot, Salesforce, a nightly
  backup export) names the mapping once and never re-maps columns by
  hand again — `FieldMapping` is scoped to `(Organization, name,
entityType)`, reusable across every future import of that shape.
- **"How do you handle CSV encoding (UTF-8 vs. Latin-1)?"** — `csv-
parse`'s `bom: true` strips a UTF-8 byte-order mark (the single most
  common "valid CSV that fails to parse" cause, from Excel exports);
  genuine non-UTF-8 encodings are out of scope this sprint — the file
  is read as UTF-8, and a mis-encoded file surfaces as garbled values
  the row-level validator rejects, not a crash.
- **"Can a user import 1 million records? What's the practical
  limit?"** — Not comfortably in this sprint's synchronous, single-
  transaction design — `DataImportStatus.PENDING` exists in the schema
  specifically as the forward-compatible seam for a future async/
  background-job import path; the practical ceiling today is whatever
  fits inside the 60s transaction timeout, likely low thousands of rows
  depending on entity complexity.
- **"How does export handle relationships (e.g. Contact → Company)?"**
  — JSON keeps the real nested object the API already returns (company
  summary, tags array, createdBy); CSV flattens to `companyId`+
  `companyName` columns and semicolon-joined tags, since CSV has no
  concept of nesting — see `ExportService`'s "CSV flattening" comment.
- **"Why is Import/Export an Admin-only feature, or is it open to all
  users?"** — Open to any authenticated Organization member, per the
  brief's own "no `import:write` gate invented" — same posture as
  every other domain controller in this codebase (Contacts, Companies,
  Deals themselves have no permission decorator either).

### Verification report

Every checklist item verified against real data, not mocked:

- Uploaded a real 2-row Contact CSV (with a `Company` column) →
  `POST /import/preview` correctly resolved "Acme Inc" to a real
  Company id and correctly rejected "TechCorp" with
  `{rowNumber: 3, field: "companyId", reason: 'Company "TechCorp" was
not found in this organization.'}` (1 valid, 1 invalid) — created
  the missing Company, re-previewed → 2 valid, 0 invalid.
- Confirmed the dry-run truly has no side effects: `GET /contacts`
  showed 0 matching rows both before and after the preview call.
- `POST /import/execute` → `{recordCount: 2, status: "SUCCESS"}`; both
  Contacts confirmed real via `GET /contacts`, with real resolved
  `companyId`s.
- Confirmed the `DataImport` audit row and the auto-saved
  `FieldMapping` (via the request's `mappingName`) both exist and are
  correct via `GET /import/history` / `GET /import/mappings`.
- **Rollback, case 1** — a 2-row file with one genuinely invalid email
  → `422`, zero rows created (validation-phase rejection, before any
  transaction opens).
- **Rollback, case 2 (the real transactional case)** — two rows with
  the _same_ email, each individually valid in isolation:
  `POST /import/preview` said 2 valid (no shared transaction at
  preview time), but `POST /import/execute` failed with `'A contact
with email "..." already exists in this organization.'` — the
  second row's dedup check correctly saw the first row's just-inserted,
  still-uncommitted row inside the shared `prisma.$transaction()`, and
  the whole transaction rolled back. Confirmed zero rows created —
  real proof of database-level atomicity, not just pre-validation.
- Imported a Deal via CSV with a `defaultPipelineId`/`defaultStageId`
  and a `Primary Contact Email` column → confirmed the created Deal has
  the correct `name`/`value`, the correct `pipelineId`, and a real
  resolved `primaryContactId` matching the Contact with that email.
- Exported Contacts as CSV → real file, correct headers, correct
  `Content-Disposition` filename, company relationships flattened.
- Exported the same Contacts as JSON → valid array, real nested
  `company` object (not flattened).
- Verified tenant isolation live with a second registered Organization:
  empty import history, empty field-mappings list, `404` on a
  cross-org mapping delete, empty export result.
- Verified the frontend end-to-end via Playwright: the full 5-step
  wizard (upload → map columns via the real Select UI → preview → 1
  valid/0 invalid → execute → "Imported 1"), the new Contact visible in
  `/contacts`, the import visible in the History tab, the saved mapping
  visible in the Field Mappings tab, and a real triggered file download
  from the Export tab — screenshotted at every step. This same pass
  caught and led to fixing the `Content-Disposition` CORS gap above.
- `pnpm build` / `pnpm lint` / `pnpm exec tsc --noEmit` all pass clean,
  repo-wide, for every app and package.

## Custom Fields

Sprint 17. The primary enabler for fork customization without code
changes — Admins add fields to Contacts, Companies, and Deals from the
UI, and they show up on the real forms and detail pages immediately.

### Scope boundary

**Fields, not Objects** — this sprint adds custom _fields_ to the three
existing entities. Custom _Objects_ (new first-class entities like
"Accounts") are reserved in the schema (`CustomObject`, unused) but not
wired to anything — explicitly a future sprint per the brief.
**No custom-field-aware search/filter** — a value can be stored and
displayed, but there is no `?customFields.industryFocus=SaaS` query
parameter on any list endpoint this sprint; see Performance
considerations. **No new permission** — every seeded Role, including
MEMBER, already carries `contact:write`/`company:write`/`deal:write`
(see `prisma/seed.ts`), and this app has never enforced a Role/
Permission decorator on a REST route (see every other Controller's
class comment) — Custom Fields inherits that same posture rather than
inventing a `custom-field:manage` gate or being the first feature to
add role enforcement.

### Architecture

```
POST /admin/custom-fields  { entityType, name, type, required, ...constraints }
        ▼
CustomFieldsController ──► CustomFieldsService ──► CustomFieldsRepository
                                                      (custom_fields table —
                                                       one row per DEFINITION)

POST /contacts  { firstName, ..., customFields: { industryFocus: "SaaS" } }
        ▼
ContactsController ──► ContactsService.create()
                          │
                          ├─► CustomFieldValidator.validateCustomFields(
                          │     organizationId, 'CONTACT', dto.customFields)
                          │       │
                          │       ├─► CustomFieldsRepository.findAllActive(...)
                          │       │     (live definitions for this org+entityType)
                          │       └─► buildZodSchema(definition).safeParse(value)
                          │             (per-field, type-specific — the ONE
                          │              place this codebase uses Zod)
                          │
                          └─► ContactsRepository.create({ ..., customFields:
                                validationResult.values })
                                  (Contact.customFields JSONB column —
                                   one column, not one migration per field)
```

### Custom field lifecycle

1. **Create a definition** — `POST /admin/custom-fields` (or the
   `/admin/settings/custom-fields` UI). `name` becomes the literal JSON
   key written into `Contact`/`Company`/`Deal.customFields`; `label` is
   the display text.
2. **Use it** — the very next `POST`/`PATCH` to `/contacts`, `/companies`,
   or `/deals` can include `customFields: { <name>: <value> }`. The
   dynamic form inputs on `/contacts/new` etc. fetch the live definition
   list on mount, so an Admin-created field appears with no frontend
   deploy.
3. **Update a definition** — `PATCH /admin/custom-fields/:id` changes
   `label`/`description`/constraints/`required`/`helpText`/
   `displayOrder`. `name`, `entityType`, and `type` are immutable (see
   below).
4. **Delete a definition** — soft-delete only. Every Contact/Company/
   Deal that already has a value under that field's `name` keeps it in
   its `customFields` JSON, untouched — the frontend simply stops
   fetching (and therefore rendering) an input or a display row for a
   definition it can no longer see. Orphaned, harmless, per the brief's
   own instruction.

### Validation flow

`CustomFieldValidator.validateCustomFields(organizationId, entityType,
customFields, { partial? })` — the one cross-module surface
`CustomFieldsModule` exports (every other module reaches custom-field
behavior through this class, never through its Repository, same "only
one exported surface per module" rule as everywhere else in this
codebase):

1. Fetch every active `CustomField` definition for this Organization +
   entity type.
2. For each key in the incoming `customFields` object: no matching
   definition → `"Unknown custom field"` error. A `null` value → marked
   for deletion (see the merge note below), not validated.
3. Otherwise, `buildZodSchema(definition).safeParse(value)` — a runtime-
   built Zod schema per field, since the shape isn't knowable until a
   database row is read (unlike every other DTO in this codebase, whose
   shape is fixed at compile time and validated with class-validator —
   see "Why Zod" below).
4. **`partial: false` (create)** — every currently-required definition
   not already covered by step 2/3 must resolve to a value, from its
   `defaultValue` if one exists, or it's a validation error. **`partial:
true` (update)** — only the keys actually present in this PATCH are
   checked; an unrelated required field simply absent from the body is
   never an error, so a pre-existing record never becomes "invalid" the
   moment something else on it changes (constraint #6 from the brief).
5. On update, the validated result is merged onto the existing
   `customFields` object (`mergeCustomFields` — a shared, stateless
   utility): new/changed keys overwrite, an explicit `null` deletes that
   one key, everything else is left exactly as it was.

### API summary

| Method | Route                          | Notes                                                                 |
| ------ | ------------------------------ | --------------------------------------------------------------------- |
| POST   | `/admin/custom-fields`         | Create a field definition. `409` on a duplicate `(entityType, name)`. |
| GET    | `/admin/custom-fields`         | Paginated list, optional `entityType` filter.                         |
| GET    | `/admin/custom-fields/:id`     | `404` (not `403`) for a foreign or nonexistent id.                    |
| PATCH  | `/admin/custom-fields/:id`     | `name`/`entityType`/`type` are immutable — not accepted here.         |
| DELETE | `/admin/custom-fields/:id`     | Soft-delete; `204`.                                                   |
| GET    | `/admin/custom-fields-catalog` | Static reference data (entity types, field types) — no DB read.       |

### Frontend overview

`/admin/settings/custom-fields` — the same hand-rolled tab-bar pattern
Sprint 16 established (CONTACT/COMPANY/DEAL tabs, no dedicated `Tabs`
UI primitive in this codebase), a `CustomFieldsTable` per tab, and a
`CustomFieldForm` whose constraint inputs (min/max length, min/max
value, options) are shown conditionally by `type`.

Two shared components consume the live definition list wherever a
Contact/Company/Deal is created, edited, or viewed:

- **`DynamicCustomFields`** — one input per active definition
  (`Input`/`Select`/`Switch` depending on `type`), wired into
  `ContactForm`/`CompanyForm`/`DealForm`'s existing controlled-values +
  submit-mapper pattern via a `customFields: Record<string, unknown>`
  bucket. Renders nothing when the Organization has no active
  definitions for that entity type.
- **`CustomFieldsDisplay`** — a read-only `label: value` grid on
  `/contacts/:id`, `/companies/:id`, `/deals/:id`, keyed off the live
  definition list (not off the entity's own `customFields` keys), so an
  orphaned value from a soft-deleted definition is silently skipped
  rather than shown as an unlabeled raw JSON key.

### Architectural decisions

- **JSONB, not one column per field** — the brief's own non-negotiable
  constraint #1, and the concrete reason a fork can add fields without
  ever running a Prisma migration. The trade-off (no per-key index, no
  native `?customFields.x=y` filtering) is accepted deliberately — see
  Performance considerations.
- **Zod for value validation, class-validator for definition CRUD** — a
  deliberate, documented split, and the first use of Zod anywhere in
  this codebase. `CreateCustomFieldDto`/`UpdateCustomFieldDto` (the
  admin-facing definition shape) are static and validated with
  class-validator, identical to every other DTO here. A `customFields`
  VALUE object's shape is different in kind — it isn't knowable until a
  `CustomField` row is read from the database at request time, which is
  exactly the problem Zod's runtime schema-building solves and
  class-validator's compile-time decorators don't.
- **Not role-gated** — see Scope boundary. The brief's own instruction
  ("Admins use `contact:write`/etc. — no `custom-field:manage`
  invented") is applied to its logical, consistent conclusion: since
  MEMBER already holds those permissions and no route in this app
  enforces them today, adding a Role check here would make Custom
  Fields _more_ restrictive than every other CRM resource, which the
  brief never asked for.
- **`name` immutable, `label` mutable** — `name` is the literal JSON key
  already written into potentially thousands of `customFields` blobs;
  renaming it would silently orphan every existing value under the old
  key with no way to detect it happened. `label` is purely cosmetic and
  safe to change freely. `type` is immutable for the same reason:
  changing TEXT → NUMBER out from under already-stored string values
  wouldn't corrupt anything (they're just left as-is), but it would make
  a definition claim a shape its own historical data doesn't honor —
  confusing rather than harmless, so it's excluded from `UpdateCustomFieldDto`
  entirely rather than allowed and left to surprise someone later.
- **Soft-delete, always** — matches this codebase's established
  "never delete data a user didn't explicitly, individually ask to
  delete" posture (`docs/02_DATABASE.md` §5) even though a CustomField
  row is one level removed from the actual data (it's a definition, not
  a value) — deleting it hard would make "was this field ever defined"
  unanswerable, and would silently strand any value still sitting in a
  `customFields` blob with no way to know what it used to mean.

### Performance considerations

- **50 fields per entity type, 100 per Organization** — enforced in
  `CustomFieldsService.createCustomField` via a `count()` query before
  insert, per the brief's own explicit trade-off. Documented, not
  silent: exceeding either returns a clear `400` naming the limit.
- **No N+1 queries** — `CustomFieldValidator` fetches the full
  definition set for an entity type in one query
  (`findAllActive`), never one query per field being validated.
- **JSONB has no per-key index** — a GIN index on `customFields` would
  help "does this key exist" lookups but not "filter Contacts where
  customFields.industryFocus = 'SaaS'" at scale, which is why that
  filter doesn't exist this sprint (see Scope boundary) rather than
  being built on an index that wouldn't actually make it fast.
- **Export reuses the same live-definition fetch** — one query per
  export call (`ExportService` → `CustomFieldValidator.
getActiveDefinitions`), not one per exported row, to build the
  dynamic `customField_<name>` CSV columns.

### Security considerations

- **Full Organization scoping** — every `CustomFieldsRepository` method
  requires `organizationId`; verified live with a second registered
  Organization (empty list, `404` — not `403` — on both a cross-org
  `GET` and a cross-org `DELETE`).
- **Unknown keys are rejected, not silently dropped or silently
  stored** — a `customFields` object with a key that has no matching
  definition is a `400`, naming the unrecognized key, rather than
  either failing mysteriously or getting written to the database as an
  un-typed, un-validated blob a future admin can't account for.
- **Input validation happens before any write** — `CustomFieldValidator`
  runs before `ContactsRepository.create`/`update` is ever called; a
  Contact is never partially written with some custom fields validated
  and others not.

### Integration with Import/Export (Sprint 16)

- **Field mapping** — a CSV/JSON column can map to `customFields.<name>`
  (a dotted-path convention `import-executor.util.ts`'s `mapFields`
  recognizes and nests into a `customFields` object on the row, rather
  than a flat, invalid top-level key). The Import Wizard's mapping
  dropdown lists every active custom field for the selected entity type
  alongside the built-in fields, labeled `"<Label> (custom)"`.
  Verified live: a `Tier` column mapped to `customFields.customerTier`
  with a valid `SELECT` option previewed and imported correctly; an
  invalid option was rejected in the preview with the real row number,
  field, and reason — nothing about custom-field errors is
  second-class next to built-in-field errors.
- **Validation reuse, one layer deeper** — `ImportService.validateOne`
  calls the same `CustomFieldValidator` `ContactsService`/
  `CompaniesService`/`DealsService.create()` call, so a preview never
  reports a row "valid" that would actually fail custom-field
  validation at execute time.
- **Export** — `ExportService` adds one `customField_<name>` CSV column
  per active definition (JSON export already carries `customFields` as
  a nested object on every entity, no changes needed there). Column
  names use the stable `name`, never the editable `label`, so a
  re-import of an exported file maps straight back onto the same field.

## Duplicate Detection & Merge

Sprint 18. Helps consolidate duplicate Contacts, Companies, and Deals
without losing data or breaking relationships — AI-scored by default,
with an always-available rule-based fallback.

### Scope boundary

**Detection is entirely read-only** — `POST /duplicate-detection/scan`
and `.../score-pair` never write anything; **merge is the one write
path**, and it's transactional and permanent (no undo — see
Architectural decisions). **No custom-field-reference reassignment** —
Sprint 17's `CustomFieldType` enum has no relation/lookup type, so no
custom field anywhere in this codebase can hold a foreign-key reference
to another Contact/Company/Deal; there is nothing for a merge to fix up
here (see "What doesn't get reassigned, and why" below). **No Workflow
reassignment** — a `Workflow` never stores a specific `contactId`/
`companyId`/`dealId`; it reacts to events at request time against
`conditions: Json` (field/value rules), so there's no durable per-record
reference to repoint either. **No new permission** — merge uses the
same `contact:write`/`company:write`/`deal:write` every other CRM write
in this app already relies on.

### Architecture

```
POST /duplicate-detection/scan?entityType=CONTACT&method=both&scoreThreshold=75
        ▼
DuplicateDetectionController ──► DuplicateDetectionService
                                    │
                                    ├─► fetch up to 200 candidate records
                                    │     (ContactsService/CompaniesService/
                                    │      DealsService.findAll — same
                                    │      Organization-scoped, deletedAt:
                                    │      null query every list page uses)
                                    │
                                    ├─► scoreWithRules(a, b) for EVERY pair
                                    │     (free, synchronous — Levenshtein
                                    │      name similarity + exact email/
                                    │      phone match)
                                    │
                                    └─► scoreWithAi(a, b) for the top N
                                          rule-matched candidates only,
                                          scored CONCURRENTLY
                                            └─► AiService.generateDuplicateScore
                                                  (graceful degradation —
                                                   see "AI unavailable")

POST /merge/preview  { entityType, sourceId, targetId, mergeStrategy? }
        ▼
MergeService.previewMerge()  — read-only: fieldsAffected diff + impact counts

POST /merge/execute  (same body)
        ▼
MergeService.executeMerge()
        └─► prisma.$transaction(async (tx) => {
              1. reassign every cross-entity reference (Activity/Deal/
                 EmailMessage/Notification/Contact.companyId — via each
                 owning Service, extended with an optional `client`)
              2. soft-delete SOURCE
              3. write the merge's winning field values onto TARGET
                 (via ContactsService/CompaniesService/DealsService.update())
              4. write the MergeHistory audit row
            })
```

### Duplicate detection flow

1. **Candidate fetch** — up to 200 of an Organization's most recent
   records for the requested entity type (or, for a "Check for
   duplicates" scan scoped to one record via `recordId`, that one
   record against everyone else).
2. **Rule-based pre-filter, always** — `scoreWithRules` runs for every
   candidate pair, synchronously, in memory: exact (case-insensitive)
   email match (95), exact phone match (70), fuzzy name similarity via
   Levenshtein distance (up to 50, only above an 82%-similarity floor),
   plus a same-company bonus (+10) when a name match already fired. Only
   pairs that score above 0 here become real candidates — see
   Architectural decisions for why this exists even when AI scoring is
   requested.
3. **AI augmentation, bounded** — the top 10 rule-matched candidates
   (by rules score) are scored by `AiService.generateDuplicateScore`,
   concurrently. Verified live against a real local Ollama model (see
   Performance considerations) — every AI response includes a real
   `score`/`reasoning`/`matchedFields`, not a stub.
4. **Combine, filter, sort** — `combinedScore = max(aiScore ?? 0,
rulesScore)` for every candidate; pairs below `scoreThreshold`
   (default 75, configurable via `PATCH /duplicate-detection/rules`,
   per entity type) are dropped; the rest are sorted by score and
   paginated (20 per page).

### Merge flow

1. **Preview** (`POST /merge/preview`) — fetches source and target,
   computes `fieldsAffected` (every field that actually differs, each
   with `{source, target, winner}` — default winner is `target`, per
   the brief's own "if not specified, default to target"), a
   client-previewable `mergedRecord`, and `relatedRecordsImpact` (real
   counts: how many Activities/Deals/EmailMessages/Notifications
   reference the source record). Writes nothing.
2. **Field selection** — the frontend's `MergePreviewModal` lets a user
   flip any field's winner, and choose a strategy for `tags`
   (`union`/`source`/`target`, default `union` — never silently drops
   either side's tags) and `customFields`
   (`merge`/`source`/`target`, default `merge` — combine, target wins
   ties, the brief's own literal wording) — recomputed entirely
   client-side (both raw values are already in the preview response),
   no extra round trip per toggle.
3. **Execute** (`POST /merge/execute`, same body plus the final
   `mergeStrategy`) — one `prisma.$transaction()`:
   1. Reassign every cross-entity reference (see the API summary's file
      list below).
   2. Soft-delete SOURCE.
   3. Write the winning field values onto TARGET, through the exact
      same `ContactsService`/`CompaniesService`/`DealsService.update()`
      the REST API itself uses.
   4. Write one `MergeHistory` audit row.

   Steps 2 and 3 are ordered deliberately — see Architectural decisions.

4. **Audit** (`GET /merge/history`, `GET /merge/history/:id`) — every
   merge, success or failure, is permanently recorded.

### API summary

| Method | Route                             | Notes                                                                                               |
| ------ | --------------------------------- | --------------------------------------------------------------------------------------------------- |
| POST   | `/duplicate-detection/scan`       | Query params (`entityType`, `scoreThreshold?`, `method?`, `recordId?`, `page`, `limit`); read-only. |
| POST   | `/duplicate-detection/score-pair` | Score two specific records; read-only.                                                              |
| GET    | `/duplicate-detection/rules`      | Per-`entityType` threshold/method config.                                                           |
| PATCH  | `/duplicate-detection/rules`      | Updates one entity type's config.                                                                   |
| POST   | `/merge/preview`                  | Dry-run; shows `fieldsAffected` + impact counts.                                                    |
| POST   | `/merge/execute`                  | Transactional; writes a `MergeHistory` row either way.                                              |
| GET    | `/merge/history`                  | Paginated audit trail, optional `entityType` filter.                                                |
| GET    | `/merge/history/:id`              | Full detail — `fieldsKept`, `error` (if `FAILED`).                                                  |

What actually gets reassigned on merge, by entity type:

| Merging | Reassigned                                                                                                                                                             |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CONTACT | `Activity.contactId`, `Deal.primaryContactId`, `EmailMessage.contactId`, `Notification.entityId` (where `entityType: 'contact'`), tags (union), `customFields` (merge) |
| COMPANY | All of the above shape for `companyId` columns, plus `Contact.companyId` (every Contact at the merged-away Company moves to the surviving one)                         |
| DEAL    | `Activity.dealId`, `Notification.entityId` (where `entityType: 'deal'`) — nothing else in this schema holds a Deal foreign key                                         |

### Frontend overview

- **`DuplicateScannerModal`** — entity type / threshold / method
  controls, a "Scan" button, and a results list (score badge,
  reasoning, matched-field chips, "Review merge" → opens
  `MergePreviewModal`). When opened from a Contact/Company/Deal detail
  page's new "Check for duplicates" button, the entity type is fixed
  and every scan is scoped to that one record via `recordId`.
- **`MergePreviewModal`** — side-by-side source/target field values,
  click-to-toggle winner per field, strategy pickers for tags/custom
  fields, live impact-count badges, and an explicit "this is permanent"
  notice before the "Confirm merge" button.
- **`MergeHistoryTable`** — the audit trail, click a row to expand
  `fieldsKept`/`error` inline (no separate detail fetch needed on
  click — kept lean by re-using the already-fetched list row, same
  pattern as Sprint 16's `ImportHistoryTable`).
- **`/admin/duplicates`** — the general, not-scoped-to-one-record entry
  point (entity-type tabs + a "Scan for duplicates" button + the merge
  history table), same hand-rolled tab-bar pattern Sprint 16/17
  established.

### Architectural decisions

- **Why merge is immutable, not reversible** — once source is
  soft-deleted and every reference reassigned inside one transaction,
  there's no natural "undo" that wouldn't itself risk a second,
  different inconsistency (e.g. an Activity reassigned back to a
  Contact a user has since edited under its new identity).
  `MergeHistory`'s `fieldsKept` (every field's source/target/winner) is
  the recovery mechanism — a human can always manually reconstruct what
  changed from the audit row — rather than a reversible operation this
  codebase would have to guarantee stays correct indefinitely.
- **Why source is soft-deleted before target is updated, not after** —
  a real, subtle correctness issue caught by actually reasoning through
  the code (not just running it): if the merge strategy picks SOURCE's
  email/domain as the winning value for TARGET, `ContactsService.
update`/`CompaniesService.update`'s own dedup check
  (`assertEmailAvailable`/`assertDomainAvailable`, both already
  `deletedAt: null`-scoped) would otherwise see SOURCE itself still
  holding that exact value and falsely reject the merge as a conflict
  with a record that's about to disappear anyway. Soft-deleting source
  FIRST removes it from that check's search space before target's write
  ever runs — verified live by executing a merge where the winning
  email came from source.
- **Why rule-based matching matters even with AI configured** — it's
  not just the brief's stated fallback; it's the mechanism that makes
  AI scoring computationally possible at all. Rule-based scoring is
  free and runs for every one of the O(n²) candidate pairs a scan
  produces; only pairs it flags at all (rulesScore > 0) are ever
  eligible for an AI call. Without this pre-filter, a 200-record scan
  (≈20,000 pairs) would need 20,000 AI calls.
- **Why `combinedScore = max(aiScore ?? 0, rulesScore)`, always** — a
  real rule-based signal (e.g. an exact email match) is never
  suppressed just because AI scored the same pair lower, timed out, or
  wasn't configured. This single design choice is also what makes "AI
  unavailable → automatic rule-based fallback" true without any
  special-casing anywhere in the code: the rules score was already
  computed before AI was ever attempted.
- **Why conservative weights (email alone clears the default
  threshold; a lone name or phone match doesn't)** — the brief's own
  "better to miss a duplicate than merge wrong records." An exact email
  match (95) clears the default 75-point threshold by itself, matching
  the brief's stated rule-based default ("exact email match only"); a
  lone fuzzy-name match (up to 50) or lone phone match (70) does not —
  verified live: "Jon Doe" vs "John Doe" (92% name similarity, no other
  signal) scored 46, correctly below the default threshold.
- **One generic `MergeStrategy.fields: Record<string, 'source' |
'target'>`, not a bespoke interface per entity type** — the brief's
  own illustrative `MergeStrategy` example is per-field
  (`firstName: 'source' | 'target'`, etc.); Contact/Company/Deal have
  different field sets, so a literal per-entity-type interface would
  triple this surface for no behavioral difference. The field NAME is
  already the natural key.
- **What doesn't get reassigned, and why** — the brief names three
  Contact relationships this sprint deliberately does NOT touch, each
  for a concrete schema reason, not an oversight: `Activity.
createdById` and `ActivityMention.userId` both reference the CRM
  **User** who logged/was tagged on the Activity, never the Contact
  being merged; a Workflow's `conditions` are field/value rules
  evaluated against a live event payload, not a stored reference to
  any specific record; and no `CustomFieldType` in this codebase is a
  relation/lookup type, so no custom field anywhere can hold a live
  foreign-key reference to another Contact/Company/Deal in the first
  place.

### Performance considerations

- **Scan is bounded to 200 candidate records** — an O(n²) in-memory
  comparison over a few hundred records is fast; unbounded, it isn't.
  See `DuplicateDetectionService`'s own `MAX_SCAN_CANDIDATES` comment.
- **AI scoring is capped AND concurrent** — only the top 10
  rule-matched candidates per scan are ever sent to the model
  (`MAX_AI_SCORED_PAIRS`), scored via `Promise.all`, not one-at-a-time.
  **A real bug found and fixed through this sprint's own verification**:
  the first implementation scored candidates sequentially; against the
  real local Ollama model configured in this environment (20-38 seconds
  per call, observed live), a `method=both` scan with the original cap
  of 20 could take several minutes and exceed reasonable request
  timeouts. Fixed by (1) scoring concurrently and (2) lowering the
  default cap to 10 — re-verified live with a real timed scan
  completing in ~28s for the common "check one record" case.
- **No N+1 queries in merge** — every cross-entity reassignment is one
  `updateMany()` per table, not one query per affected row.
- **`MergeHistory` indexes** — `(organizationId, entityType,
createdAt)` backs the history list's default query shape;
  `(organizationId, sourceId, targetId)` backs "was this specific pair
  ever merged."

### Security considerations

- **Full Organization scoping** — every record fetch, count, and
  reassignment is scoped by `organizationId`; verified live with a
  second registered Organization (a cross-org merge preview 404s on
  the very first record fetch — `404`, never `403`).
- **`sourceId === targetId` is rejected** — a `400`, before any
  transaction opens.
- **A soft-deleted (already-merged) source is a `404` if merged
  again** — `fetchOne`'s underlying `findOne` already excludes
  `deletedAt: null`, so double-merging a record is structurally
  impossible, not just discouraged.
- **Not role-gated** — same reasoning as Sprint 17's Custom Fields for
  an identical brief wording ("(Admin only)"): every seeded Role
  already carries `contact:write`/`company:write`/`deal:write`, and no
  route in this app enforces a Role/Permission decorator, so a merge
  gate here would make this feature _more_ restrictive than every
  other CRM write without the brief actually asking for that.
- **Audit trail is append-only** — `MergeHistory` has no `UPDATE`/
  `DELETE` path anywhere in this codebase; it's write-once, matching
  Sprint 16's `DataImport`.

### Interview questions

- **Why merge is immutable, not reversible.** See Architectural
  decisions — no natural undo that wouldn't risk a new inconsistency;
  `MergeHistory` is the recovery mechanism, not a reversible operation.
- **How relationships are updated within one transaction.** Each
  owning Service (`ActivitiesService`/`DealsService`/`EmailService`/
  `NotificationsService`/`ContactsService`) gained a narrow
  `reassignEntityReferences`/`reassignCompanyReferences` method
  accepting the shared transaction client, called from `MergeService`
  before the source record is soft-deleted — all inside one
  `prisma.$transaction()`.
- **Why rule-based matching matters when AI is unavailable — and even
  when it's available.** It's the brief's stated fallback AND the
  free pre-filter that makes bounded, affordable AI scoring possible at
  all — see Architectural decisions.
- **How Levenshtein distance is used for fuzzy name matching.** A
  standard O(n·m) edit-distance table (`similarity-score.util.ts`),
  normalized to a 0-1 ratio and required to clear an 82% similarity
  floor before it counts as a signal at all — see the live "Jon Doe"
  vs "John Doe" test (92% similar, scored 46).
- **What happens to the source record after merge.** Soft-delete
  (`deletedAt` set), never a hard delete — consistent with every other
  entity in this codebase; it becomes invisible to every normal query
  but its id remains a valid, permanent reference inside the
  `MergeHistory` audit row.
- **How custom fields are merged.** Three explicit strategies —
  `source`/`target`/`merge` (default), where `merge` combines both
  objects with target's keys winning any tie — see
  `mergeCustomFieldValues` (field-merge-strategy.util.ts).
- **Why soft-deleted records are excluded from duplicate detection.**
  Every candidate fetch reuses the exact same `findAll`/`findOne` calls
  every list/detail page already uses, all of which filter
  `deletedAt: null` — there's no separate "exclude deleted" step to
  forget.
- **How the audit trail enables recovery if needed.** `MergeHistory.
fieldsKept` records every field's source value, target value, and
  which one won — enough for a human to manually reconstruct and
  re-enter any data a merge discarded, without the system itself
  promising a safe automated undo it can't actually guarantee.

### Verification report

Every checklist item verified against real data, not mocked:

- Rule-based scan found a real exact-email duplicate pair (two Contacts
  differing only in email casing, which Postgres's case-SENSITIVE
  unique constraint had itself allowed to coexist) at score 95.
- The same pair scored via the real, locally-configured Ollama model
  (`qwen3:4b`) returned a genuine AI score (90) and multi-sentence
  reasoning — not a stub; `combinedScore` correctly took the higher of
  the two (95, from rules).
- Fuzzy name matching verified live: "Jon DoeTest2" vs "John DoeTest2"
  scored 46 (92% similarity) — correctly below the default 75
  threshold, and correctly surfaced when the threshold was lowered,
  proving both the conservative default AND the underlying detection
  actually work.
- Preview showed accurate `fieldsAffected` (first/last name, email,
  phone all correctly diffed) and accurate `relatedRecordsImpact`
  counts (a real Activity + a real Notification on the source record,
  counted correctly before the merge ever ran).
- Executed a real merge with a custom strategy (kept source's phone
  since target's was blank) → confirmed: source now `404`s (soft-
  deleted), target has the merged phone number, target's own Timeline
  now includes the reassigned Activity that used to belong to source,
  and `GET /merge/history/:id` shows the exact real audit row
  (`fieldsKept`, real `mergedBy` user, `SUCCESS`).
- Created a Deal with `primaryContactId` pointing at a soon-to-be-
  merged Contact → after the merge, `GET /deals/:id` confirmed
  `primaryContactId` now points at the surviving target Contact.
- `sourceId === targetId` → `400`, before any transaction opens.
- Re-merging an already-merged (soft-deleted) source → `404`.
- Tenant isolation: a second registered Organization got a `404` (not
  `403`) previewing a merge using another Organization's real Contact
  IDs.
- `GET`/`PATCH /duplicate-detection/rules` confirmed to persist
  per-entity-type independently (changing CONTACT's threshold to 90
  left COMPANY's default of 75 untouched).
- **Real bug found and fixed via live testing**: the original
  sequential AI-scoring implementation could make a `method=both` scan
  take several minutes against a genuinely slow local model — see
  Performance considerations for the concurrency fix and re-verification.
- Verified the frontend end-to-end via Playwright: `/admin/duplicates`
  loads with a real merge-history row, a rules-only scan surfaces a
  real result with a score badge, and clicking "Review merge" opens a
  working `MergePreviewModal` showing real impact counts and the
  "permanent" notice — zero page errors.
- `pnpm build` / `pnpm lint` / `pnpm exec tsc --noEmit` all pass clean,
  repo-wide, for every app and package.

## Frontend pages

All under `apps/web/app/`, all requiring a logged-in session except
`/login` and `/register`:

| Route                           | Purpose                                                                                                                                                                                                                                               |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/login`, `/register`           | Minimal auth bridge — not one of Sprint 2's explicitly listed pages, but a hard prerequisite for the Contacts pages to be reachable at all (see the Sprint 2 implementation report for why).                                                          |
| `/contacts`                     | List — search box, status/source filters, sortable column headers, pagination, linked Company column.                                                                                                                                                 |
| `/contacts/new`                 | Create contact form. Supports `?companyId=` to pre-select a Company (used by the "Add contact" quick action on a Company's detail page).                                                                                                              |
| `/contacts/[id]`                | View a single contact, including its linked Company (if any) — now also embeds AI Summary (Sprint 7) and a "Draft Follow-up Email" AI Assistant card (Sprint 8).                                                                                      |
| `/contacts/[id]/edit`           | Edit form, pre-filled.                                                                                                                                                                                                                                |
| `/companies`                    | List — search box, industry filter, sortable column headers (name/employee count/created), pagination.                                                                                                                                                |
| `/companies/new`                | Create company form, fields grouped into Company / Contact & web presence / Address / Description & notes sections.                                                                                                                                   |
| `/companies/[id]`               | View a company's details plus its related Contacts and contact count, with quick actions (e.g. "Add contact" pre-fills that Contact's Company) — now also embeds a "Timeline" section (see below).                                                    |
| `/companies/[id]/edit`          | Edit form, pre-filled.                                                                                                                                                                                                                                |
| `/activities`                   | The global Activities Feed — date-grouped timeline cards, a standing "Pinned" shelf, and a Timeline Filters bar (type, user, date range, pinned, search).                                                                                             |
| `/activities/new`               | Log-activity form. Supports `?contactId=`/`?companyId=` to pre-select (used by the "Log activity" quick action on Contact/Company detail pages).                                                                                                      |
| `/activities/[id]`              | Activity details — full Markdown-rendered content, pin/unpin, linked Contact/Company/Deal, mentions.                                                                                                                                                  |
| `/activities/[id]/edit`         | Edit form, pre-filled.                                                                                                                                                                                                                                |
| `/deals`                        | The **Kanban board** — the primary Deals surface, not a CRUD table. Pipeline switcher, search/owner/priority filters, drag-and-drop cards, collapsible columns, per-stage deal counts and totals, polished loading/empty/error states.                |
| `/deals/new`                    | Create deal form. Supports `?pipelineId=`/`?stageId=` (the Kanban column's "+" quick action) and `?companyId=`/`?primaryContactId=` to pre-select.                                                                                                    |
| `/deals/[id]`                   | Deal details — an inline Stage-move `Select` (moves the Deal the same way dragging its card would), all fields, an embedded Timeline (see below), AI Summary (Sprint 7), and an "AI Sales Assistant" section with four AI Assistant cards (Sprint 8). |
| `/deals/[id]/edit`              | Edit form, pre-filled. Does **not** show Pipeline/Stage fields — see `DealForm`'s `mode` prop and the README's Deals §Stage transitions.                                                                                                              |
| `/pipelines`                    | Pipeline Manager — create, archive/unarchive, delete, and jump to a Pipeline's board or settings.                                                                                                                                                     |
| `/pipelines/new`                | Create pipeline form (name + description only — Stages are auto-seeded).                                                                                                                                                                              |
| `/pipelines/[id]`               | Pipeline Settings — rename/archive the Pipeline; add, rename, delete, and reorder (↑/↓ buttons) its Stages.                                                                                                                                           |
| `/settings`                     | AI Status only (Sprint 6) — read-only display of the configured provider, model, streaming flag, and whether a credential is present for it (`GET /ai/health`). No AI feature, no chatbot, no playground — just the config the future ones will read. |
| `/knowledge-base`               | Document list (search, status filter, upload button/hidden file input) with an `AiRagPanel` query section at the top and Reindex/Delete actions per row (Sprint 9).                                                                                   |
| `/knowledge-base/[id]`          | Document details — status/chunk-count badges, Reindex/Delete, full extracted content (via `MarkdownContent`), and the raw chunk list with per-chunk section-title metadata (Sprint 9).                                                                |
| `/automation`                   | Workflow List — Test/Edit/Enable-Disable/Delete per row, condition/event/action-count badges, manual test results rendered inline (Sprint 10).                                                                                                        |
| `/automation/new`               | Create workflow form — the sprint's "simple visual builder" (Event → Condition → Actions), via `WorkflowForm`.                                                                                                                                        |
| `/automation/[id]/edit`         | Edit form, pre-filled — same `WorkflowForm`, full-state resubmission on save.                                                                                                                                                                         |
| `/chat`                         | AI Chat Assistant — conversation sidebar (new/rename/delete) + message thread (markdown, source cards, copy, retry, auto-scroll) (Sprint 11); extended with a tool-call confirmation card and tool-result indicators (Sprint 12).                     |
| `/email`                        | Email landing — connected-account status at a glance, a 5-message recent preview, links to Accounts and the Inbox (Sprint 13).                                                                                                                        |
| `/email/accounts`               | Account settings — connect a mailbox (SMTP+IMAP form), per-account Sync now / Disconnect, live status/last-synced/last-error (Sprint 13).                                                                                                             |
| `/email/messages`               | The **Inbox** — search, account/direction filters, `DataTable` + pagination, a "Linked to" Contact/Company chip per row, Compose (Sprint 13).                                                                                                         |
| `/email/messages/[id]`          | Email viewer + **Thread viewer**, combined — every message sharing a thread, oldest first, with Reply pre-filling the same `ComposeDialog` (Sprint 13).                                                                                               |
| `/notifications`                | Search/filter (type, priority, read state) + paginate every notification, Mark read/Delete per row, Mark all read (Sprint 14).                                                                                                                        |
| `/leads`                        | Contacts with `status: LEAD` — search, source/score-range filters, sortable score-color-coded table, checkbox bulk convert (Sprint 15).                                                                                                               |
| `/admin/import-export`          | Four hand-rolled tabs — Import (5-step wizard: upload → map → preview → confirm), Export (entity/format/filter panel with real file download), History (audit trail, expandable errors), Field Mappings (list/delete + raw-JSON create) (Sprint 16).  |
| `/admin/settings/custom-fields` | Three hand-rolled tabs (CONTACT/COMPANY/DEAL) — table of active field definitions per tab, plus a create form with constraint inputs shown conditionally by field type (Sprint 17).                                                                   |
| `/admin/duplicates`             | Entity-type tabs, a "Scan for duplicates" button opening the scanner modal, and the merge-history audit table (Sprint 18).                                                                                                                            |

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

(Sprint 18) `/contacts/[id]`, `/companies/[id]`, and `/deals/[id]` each
also gained a **"Check for duplicates" quick action**, opening the same
`DuplicateScannerModal` the general `/admin/duplicates` page uses, pre-
scoped to that one record via `recordId` — see "Duplicate Detection &
Merge §Frontend overview."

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

**Design choices worth calling out (Automation, Sprint 10):**

- **A plain list, not a paginated DataTable** — same reasoning as
  `/pipelines`: an Organization hand-authors a handful of automation
  rules, not hundreds, so the heavier list machinery built for
  Contacts/Companies/Deals would be overkill here.
- **The Condition field picker is a closed `Select`, never a free-text
  key** — `WORKFLOW_CONDITION_FIELDS` in `@agentcrm/types` is the exact
  same fixed list the backend's `evaluateWorkflowCondition` checks
  against, so a user can never build a condition that silently never
  matches because of a typo'd field name.
- **Action reordering is ↑/↓ buttons, not drag-and-drop** — identical
  choice, and identical reasoning, to Sprint 5's Pipeline Stage
  reordering: simpler to build, and the sprint brief explicitly rules out
  a drag-and-drop builder for Workflows too.
- **The manual test's result renders inline on the list row**, not a
  modal or a separate page — a test is meant to be a quick, low-friction
  "does this actually work" check; navigating away and back would add
  friction to the one part of this UI meant to remove it.
- **Added a `Switch` component** (`components/ui/switch.tsx`, wrapping
  `@base-ui/react/switch` — the same headless library `select.tsx`
  already wraps, not a new dependency) for the Enabled/Condition toggles
  — the first boolean-toggle UI in this app that isn't just a Button
  (Pipelines' "Show archived" precedent), because a Workflow's Enabled
  state is a persisted field a user flips repeatedly, not a one-off
  filter.

**Design choices worth calling out (Email, Sprint 13):**

- **A hand-rolled `Dialog`, not a new Radix dependency** — see Email
  Integration §Architectural decisions above; `ComposeDialog` is the
  first modal anywhere in this app.
- **One `ComposeDialog`, not separate New/Reply components** — a reply
  is a send with `inReplyToMessageId` and pre-filled To/Subject; the
  same component, same validation, same error handling either way.
- **Never `dangerouslySetInnerHTML` on a synced email's `bodyHtml`** —
  see Email Integration §Security; the Thread viewer renders `bodyText`
  or a tag-stripped extraction, never raw HTML from an untrusted sender.
- **Email History sits directly above Timeline on Contact/Company
  pages**, same `Card` shell and compact row list as `EntityTimeline` —
  reads as one integrated history section without a merged backend
  query (see Email Integration §Architectural decisions).

**Design choices worth calling out (Notifications, Sprint 14):**

- **A hand-rolled dropdown, not a new popover dependency** — same
  "no Radix in this project" convention Sprint 13's `Dialog` follows;
  `NotificationBell`'s panel is a plain absolutely-positioned `div`
  toggled by local state, closing on an outside click.
- **The bell fetches on mount, on open, and after mutations — never on
  an interval** — see Notifications §Performance considerations; there
  is deliberately no `setInterval` polling anywhere in this component.
- **One `notificationLink()` helper, not per-entity-type branching
  scattered across the bell and the list page** — both surfaces call
  the same function from `lib/notification-link.ts`, so adding a new
  linkable entity type is a one-line change in one place.

**Design choices worth calling out (Leads, Sprint 15):**

- **`LeadScoringCard` is its own component, not a reuse of Sprint 8's
  generic `AiAssistantCard`** — that component is read-only display;
  this one also needs a manual score input and Save, a shape
  `AiAssistantCard`'s render-prop has no room for. Its click-to-
  generate button and loading/retry states still follow that same
  established pattern.
- **`ConvertLeadModal` reuses Sprint 13's hand-rolled `Dialog`** — the
  second real use of that component (the first was `ComposeDialog`),
  confirming it generalizes past the one feature it was built for.
- **The Deal picker is a plain `Select` populated once on open, not a
  live-typeahead combobox** — a deliberate simplification for this
  sprint's scale (an Organization's open Deals, capped at 50); called
  out here rather than silently passed off as full search.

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
│   │   │                   knowledge-base/ (+ [id] — Sprint 9),
│   │   │                   automation/ (+ new, [id]/edit — Sprint 10),
│   │   │                   chat/ (Sprint 11, extended Sprint 12),
│   │   │                   email/ (+ accounts/, messages/[id] — Sprint 13),
│   │   │                   notifications/ (Sprint 14),
│   │   │                   leads/ (Sprint 15),
│   │   │                   admin/import-export/ (Sprint 16),
│   │   │                   admin/settings/custom-fields/ (Sprint 17),
│   │   │                   admin/duplicates/ (Sprint 18)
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
│   │   │                    rag/ (ai-rag-panel.tsx — Sprint 9),
│   │   │                    automation/ (workflow-form.tsx — Sprint 10),
│   │   │                    chat/ (conversation-sidebar.tsx, chat-thread.tsx — Sprint 11;
│   │   │                      tool-card.tsx — Sprint 12),
│   │   │                    email/ (compose-dialog, account-card, connect-account-form,
│   │   │                      message-bubble, email-history-card — Sprint 13),
│   │   │                    notifications/ (notification-bell.tsx — Sprint 14),
│   │   │                    leads/ (lead-scoring-card.tsx, convert-lead-modal.tsx — Sprint 15),
│   │   │                    import-export/ (import-wizard.tsx, export-panel.tsx,
│   │   │                      import-history-table.tsx, field-mappings-panel.tsx —
│   │   │                      Sprint 16),
│   │   │                    custom-fields/ (dynamic-custom-fields.tsx — form inputs,
│   │   │                      custom-fields-display.tsx — read-only detail-page
│   │   │                      view, custom-field-form.tsx, custom-fields-table.tsx —
│   │   │                      Sprint 17),
│   │   │                    duplicates/ (duplicate-scanner-modal.tsx,
│   │   │                      merge-preview-modal.tsx, merge-history-table.tsx —
│   │   │                      Sprint 18),
│   │   │                    ui/ (+ switch.tsx — Sprint 10; dialog.tsx — Sprint 13)
│   │   └── lib/            api-client.ts, auth-context.tsx, format.ts (relative-time/
│   │                         date-grouping/currency-formatting helpers),
│   │                         strip-html.ts (Sprint 13 — see README §Security),
│   │                         notification-link.ts (Sprint 14),
│   │                         import-field-catalog.ts, extract-file-columns.ts
│   │                         (Sprint 16 — UI-population helpers only, never a
│   │                         validation source; see README),
│   │                         clean-custom-fields.ts (Sprint 17 — strips blank
│   │                         values before submit; see README),
│   │                         merge-record-display.ts (Sprint 18 — one-line
│   │                         display name per entity type; see README)
│   └── api/             NestJS backend
│       └── src/
│           ├── auth/          Register/login/refresh/logout/me, guards, JWT strategy
│           ├── users/          User entity, password hashing/verification
│           ├── organizations/    Organization, Membership, Role/Permission (seeded);
│           │                       gained its first controller in Sprint 4
│           │                       (GET /organizations/members)
│           ├── contacts/          Contact CRUD, pagination/search/filter/sort, Tags;
│           │                       leadScore/convertedAt columns added Sprint 15
│           │                       (read via ContactResponseDto, written only by leads/)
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
│           │                            parseAiEmailContent/parseAiLeadScoreContent/
│           │                            parseAiDuplicateScoreContent),
│           │                            prompts/ (registry + builder + 14 templates, 11
│           │                            structured-JSON; deal-context-template.ts —
│           │                            shared block reused by 4 Sprint 8 templates;
│           │                            chat-answer/tool-decision/tool-response —
│           │                            Sprints 11-12; lead-scoring — Sprint 15;
│           │                            duplicate-scorer — Sprint 18),
│           │                            tools/ (registry + 9 declarative definitions —
│           │                            8 from Sprint 6, get_pipeline added Sprint 12 —
│           │                            executed for the first time by
│           │                            apps/api/src/agent/, Sprint 12),
│           │                            interfaces/, dto/, GET /ai/health,
│           │                            AiService.generateSummary/generateRecommendation/
│           │                            generateEmailDraft/generateRagAnswer/
│           │                            generateChatAnswer/generateToolDecision/
│           │                            generateToolResponse/generateLeadScore/
│           │                            generateDuplicateScore (share one private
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
│           ├── workflows/              Automation Workflows — Sprint 10.
│           │                            workflows.service.ts (CRUD + the
│           │                            @OnEvent('...') handleEvent listener),
│           │                            workflow-action-executor.service.ts
│           │                            (CREATE_ACTIVITY/GENERATE_AI_EMAIL/
│           │                            GENERATE_AI_NEXT_ACTION), condition-evaluator.util.ts,
│           │                            render-template.util.ts, repositories/
│           │                            (WorkflowsRepository), interfaces/
│           │                            (WorkflowEventPayload), WorkflowsController
│           │                            (8 routes, its own rate limiter — `test` can
│           │                            trigger a real AI call, same as ai-summary's/
│           │                            ai-sales's/rag's)
│           ├── chat/                    AI Chat Assistant — Sprint 11.
│           │                            chat.service.ts (sendMessage/regenerate — the
│           │                            retrieve→prompt→generate→persist pipeline),
│           │                            conversation.service.ts (CRUD + assertOwned),
│           │                            repositories/ (ConversationsRepository,
│           │                            ConversationMessagesRepository — no
│           │                            organizationId on messages, see README),
│           │                            formatting/ (generate-conversation-title,
│           │                            format-conversation-history), ChatController
│           │                            (6 routes, its own rate limiter)
│           ├── agent/                   AI Agent / Tool Calling — Sprint 12.
│           │                            agent.service.ts (decide/confirm — the
│           │                            dispatch→validate→execute→respond pipeline),
│           │                            tool-dispatcher.service.ts (asks AiService
│           │                            which tool, if any), tool-validation.service.ts
│           │                            (permission + argument-shape checks, never
│           │                            entity/org checks — see README), tool-executor.service.ts
│           │                            (dispatch table into existing business Services),
│           │                            formatting/ (format-tools-for-prompt),
│           │                            AgentController (3 routes, its own rate limiter)
│           ├── email/                   Email Integration — Sprint 13.
│           │                            email.service.ts (account connect/disconnect/list,
│           │                            message query/get/thread), email-sync.service.ts
│           │                            (incremental IMAP sync + threading),
│           │                            email-send.service.ts (SMTP send + save-sent/
│           │                            save-failed), email-linking.service.ts
│           │                            (auto-link by address/domain, read-only),
│           │                            providers/ (email-provider.interface.ts —
│           │                            EmailSendProvider/EmailFetchProvider;
│           │                            smtp.provider.ts wraps nodemailer;
│           │                            imap.provider.ts wraps imapflow + mailparser),
│           │                            crypto/ (EmailCredentialCipher — AES-256-GCM),
│           │                            errors/ (EmailProviderError), repositories/
│           │                            (EmailAccountsRepository, EmailMessagesRepository),
│           │                            formatting/ (buildEmailSnippet), dto/,
│           │                            EmailController (10 routes)
│           ├── notifications/           Notifications — Sprint 14, extended Sprint 15.
│           │                            No feature-module imports at all — see README.
│           │                            notifications.service.ts (list/unread/markRead/
│           │                            markAllRead/remove), notification-delivery.service.ts
│           │                            (15 stacked @OnEvent listeners, 2 methods),
│           │                            formatting/ (notification-formatter.util.ts —
│           │                            the one place that knows event -> title/body/
│           │                            priority), interfaces/ (NotificationEventPayload,
│           │                            the 11-event-name vocabulary — LEAD_CONVERTED
│           │                            added Sprint 15), repositories/
│           │                            (NotificationsRepository), dto/,
│           │                            NotificationsController (5 routes)
│           ├── leads/                    Lead Management — Sprint 15. leads.service.ts
│           │                            (getLeads/getLead/updateLeadScore/convertLead/
│           │                            getAiScore), repositories/leads.repository.ts
│           │                            (a second Repository over the `contacts` table —
│           │                            see README's Architectural decisions),
│           │                            formatting/lead-score-formatter.util.ts
│           │                            (scoreLeadWithRules), interfaces/
│           │                            (LeadScoringResult), dto/, LeadsController
│           │                            (5 routes, incl. GET /ai/leads/:id/score)
│           ├── import-export/            CSV/JSON Import/Export — Sprint 16.
│           │                            import.service.ts (parse/map/normalize/validate/
│           │                            previewImport/executeImport — one shared
│           │                            prisma.$transaction() per execute),
│           │                            export.service.ts (paginated fetchAll + in-memory
│           │                            date-range filter + CSV-flatten/JSON-nest),
│           │                            validators/ (Contact/Company/DealImportValidator —
│           │                            each wraps validateAgainstDto against the real
│           │                            CreateXDto), utils/ (csv-parser, json-parser,
│           │                            import-executor — mapFields/normalizeRow,
│           │                            validate-against-dto), repositories/
│           │                            (DataImportRepository, FieldMappingRepository),
│           │                            dto/, ImportExportController (7 routes, no
│           │                            permission decorator — see README)
│           ├── custom-fields/            Custom Fields — Sprint 17.
│           │                            custom-fields.service.ts (definition CRUD +
│           │                            50/entity-type + 100/org limits),
│           │                            validators/custom-field.validator.ts
│           │                            (CustomFieldValidator — the module's one
│           │                            exported cross-module surface; validates a
│           │                            customFields value object against live
│           │                            definitions, used by ContactsService/
│           │                            CompaniesService/DealsService AND by
│           │                            import-export/'s ImportService/ExportService),
│           │                            utils/ (build-zod-schema — the only Zod usage
│           │                            in this codebase, merge-custom-fields),
│           │                            repositories/custom-fields.repository.ts,
│           │                            dto/, CustomFieldsController (6 routes under
│           │                            /admin, no permission decorator — see README)
│           ├── duplicate-detection/       Duplicate Detection & Merge — Sprint 18.
│           │                            duplicate-detection.service.ts (scan/score —
│           │                            rule-based pre-filter always runs, AI augments
│           │                            only the top rule-matched candidates,
│           │                            concurrently), merge.service.ts (preview +
│           │                            transactional execute — reassign refs →
│           │                            soft-delete source → update target → audit
│           │                            row, in that order, see README for why),
│           │                            utils/ (rule-based-matcher — Levenshtein name
│           │                            similarity + exact email/phone match,
│           │                            record-adapter, field-merge-strategy),
│           │                            repositories/merge-history.repository.ts,
│           │                            dto/, DuplicateDetectionController (8 routes,
│           │                            no permission decorator — see README).
│           │                            ContactsService/CompaniesService/DealsService/
│           │                            ActivitiesService/EmailService/
│           │                            NotificationsService each gained a narrow
│           │                            `reassignEntityReferences`/
│           │                            `reassignCompanyReferences`/
│           │                            `countEntityReferences` method for this
│           │                            sprint (Email/Notifications also gained
│           │                            their first-ever module export)
│           ├── prisma/            PrismaService/PrismaModule
│           ├── health/             GET /health (public)
│           └── config/              Environment validation (incl. AI_*/OLLAMA_BASE_URL,
│                                       EMAIL_ENCRYPTION_KEY — Sprint 13)
├── packages/
│   ├── config/          Shared ESLint preset for plain TS packages
│   ├── types/            Shared TypeScript types (Contact, Company, Deal, Pipeline,
│   │                       PipelineStage, Activity, OrganizationMember, AiHealthResponse
│   │                       (Sprint 6), AiSummaryResponse (Sprint 7),
│   │                       AiRecommendationResponse/AiEmailDraftResponse (Sprint 8),
│   │                       Document/DocumentSummary/AiRagAnswerResponse (Sprint 9),
│   │                       Workflow/WorkflowAction/WorkflowExecutionResult (Sprint 10),
│   │                       Conversation/ConversationMessage/ChatAnswerResponse (Sprint 11),
│   │                       AgentResponse/ToolDecision/ToolExecutionResult/
│   │                       AgentToolDefinition (Sprint 12),
│   │                       EmailAccount/EmailMessage/EmailAttachment/
│   │                       ConnectEmailAccountInput/SendEmailInput (Sprint 13),
│   │                       Notification/NotificationType/NotificationPriority/
│   │                       MarkAllReadResult (Sprint 14),
│   │                       Lead/LeadsQueryParams/ConvertLeadInput/
│   │                       UpdateLeadScoreInput/AiLeadScoreResponse (Sprint 15),
│   │                       DataImportRecord/FieldMappingRecord/ImportPreviewResult/
│   │                       ImportExecuteResult/ExportRequestInput/ExportFilters
│   │                       (Sprint 16),
│   │                       CustomField/CreateCustomFieldInput/
│   │                       UpdateCustomFieldInput/CustomFieldsCatalog (Sprint 17),
│   │                       DuplicateMatch/MergeStrategy/MergePreviewResult/
│   │                       MergeExecuteResult/MergeHistoryRecord/
│   │                       DuplicateDetectionRules (Sprint 18),
│   │                       pagination, etc.) — has a real build step; see note below
│   └── ui/                Placeholder for a shared component library
├── prisma/
│   ├── schema.prisma       Organization (duplicateDetectionRules — Sprint 18), User,
│   │                        Membership, Role, Permission, RolePermission,
│   │                        RefreshToken, Contact (leadScore/convertedAt — Sprint 15;
│   │                        customFields — Sprint 17), Tag,
│   │                        ContactTag, Company (customFields — Sprint 17),
│   │                        CompanyTag, CompanyTagAssignment, Activity,
│   │                        ActivityAttachment, ActivityMention, Pipeline,
│   │                        PipelineStage, Deal (customFields — Sprint 17), DealTag,
│   │                        DealTagAssignment, Document, DocumentChunk,
│   │                        DocumentQueryLog, Workflow, WorkflowAction,
│   │                        Conversation, ConversationMessage,
│   │                        EmailAccount, EmailMessage, EmailAttachment,
│   │                        Notification (LEAD_CONVERTED value added Sprint 15),
│   │                        DataImport, FieldMapping (Sprint 16 — uuid PKs, not the
│   │                        brief's suggested cuid(), see README §Architectural
│   │                        decisions), CustomField, CustomObject (Sprint 17 —
│   │                        CustomObject declared but not wired to anything, see
│   │                        README's Scope boundary), MergeHistory (Sprint 18 —
│   │                        uuid PKs, no `sourceId`/`targetId` foreign key — see
│   │                        that model's own comment)
│   ├── seed.ts               Seeds OWNER/ADMIN/MEMBER roles + permissions (org-management
│   │                            + ten CRM resource keys granted to every role — Sprint 12;
│   │                            no new permission for Sprint 13-18 — see README)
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
- No automated tests yet (explicitly out of scope through Sprint 18) — the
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
