# AgentCRM — Authentication Architecture

**Document Owner:** Engineering / Security
**Status:** Draft v1.0
**Last Updated:** 2026-07-24
**Stack:** NestJS · PostgreSQL · Prisma · JWT · bcrypt

> **Scope note:** This document describes the authentication and authorization architecture conceptually — flows, guarantees, and the reasoning behind them — not implementation. It contains no code. See [01_PRD.md](01_PRD.md) for product context, [02_DATABASE.md](02_DATABASE.md) for the Identity & Access entities (Users, Organizations, Organization Members, Roles, Permissions, API Keys) this design operates on, and [04_ARCHITECTURE.md §9](04_ARCHITECTURE.md#9-security-architecture) for how this fits the layered backend (Middleware → Guards → Controllers → Services → Repositories). This document is the detailed design that section summarizes.

---

## 1. Authentication Philosophy

AgentCRM's authentication model rests on one distinction that shapes everything below: **authentication answers "who," authorization answers "what, in which Organization"** — and the second question is never fully answered by the first alone. A valid identity proves a person is who they claim to be; it says nothing on its own about which Organization's data they may touch or which actions they may take. Every protected request must resolve both.

- **Stateless where it can be, stateful only where it must be.** Access tokens (JWTs) are verified without a database round-trip, preserving the horizontal scalability described in [04_ARCHITECTURE.md §12](04_ARCHITECTURE.md#12-scalability). Statefulness is reintroduced deliberately, and only, where revocability genuinely requires it — refresh tokens and sessions (see §5, §13) — not as a default.
- **Defense in depth, not a single gate.** No single control is trusted alone: token validity, live Organization membership, Role permissions, and Repository-level tenant scoping are four independent checks that must all agree before data moves. A bug in any one layer doesn't collapse the whole system, per the layered Guard design in §9–§11.
- **Fail closed.** Every route is protected by default; a route becomes public only via an explicit, visible declaration (§12). Missing Organization context, an expired token, or an unresolved permission denies the request — ambiguity never resolves in the requester's favor.
- **AI agents inherit human authority; they never exceed it.** When the AI Layer acts via Tool Calling (see [04_ARCHITECTURE.md §7](04_ARCHITECTURE.md#7-tool-calling-architecture)), it operates under the same JWT-derived identity, Organization, and Role as the user it's acting on behalf of. There is no separate, standing "AI" credential with its own authority.
- **Boring, proven primitives.** JWT and bcrypt are industry-standard, heavily audited building blocks — this design deliberately avoids novel or custom cryptographic schemes, consistent with the "boring, proven technology at the core" principle in [01_PRD.md §18](01_PRD.md#18-product-principles).

---

## 2. Registration Flow

Two distinct entry points share one underlying flow, diverging only in whether a new Organization is created:

```
Submit email + password (+ name)
        │
        ▼
Validate input (email format, password policy)
        │
        ▼
Check email uniqueness (case-insensitive)
        │
        ▼
Hash password (bcrypt)
        │
        ▼
Create User record
        │
        ├── No invitation token ──────► Create new Organization
        │                                 → caller becomes Owner + Admin
        │
        └── Invitation token present ─► Validate invitation
                                          → join existing Organization
                                            with the Role the invite specifies
        │
        ▼
Create Organization Member (User ↔ Organization ↔ Role)
        │
        ▼
Generate email verification token, send verification email
        │
        ▼
Issue access + refresh token pair (see §4, §5)
        │
        ▼
Audit Log: "user registered"
```

The user is usable immediately after registration — email verification does not block login (see §16) — but the account starts in an unverified state that gates specific sensitive actions until confirmed. Invitation-based registration never creates a new Organization; it always joins the Organization named in the invitation, with the Role the inviter selected, closing off a path where an invitee could self-escalate by registering "fresh" instead of accepting the invite.

---

## 3. Login Flow

```
Submit email + password
        │
        ▼
Look up User by email (case-insensitive)
        │
        ▼
Verify password (bcrypt.compare)
        │  ── mismatch or no such user → identical generic error (§18)
        ▼
Check account status (not soft-deleted, not locked)
        │
        ▼
Resolve Organization context
        │  ── one Organization  → default to it
        │  ── multiple Organizations → return the list; client selects,
        │                              or a follow-up call requests a
        │                              token scoped to a specific one
        ▼
Issue access + refresh token pair, scoped to (User, Organization, Role)
        │
        ▼
Audit Log: "login"
```

A failed attempt at any step above the token-issuance line returns the same generic error and produces an Audit Log "failed login attempt" entry — the two failure paths (wrong password vs. unknown email) are indistinguishable to the caller by design (see §18, user enumeration).

---

## 4. JWT Strategy

The access token is a short-lived, signed JWT presented on every request via the `Authorization: Bearer` header. Its claims are deliberately minimal:

| Claim         | Meaning                                    | Why it's there                                                                                               |
| ------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `sub`         | User ID                                    | The "who"                                                                                                    |
| `org`         | Active Organization ID                     | The tenant context this token is scoped to                                                                   |
| `role`        | The caller's Role within that Organization | Coarse-grained authorization input for Guards                                                                |
| `jti`         | Unique token ID                            | Correlates a token to Audit Log entries; supports targeted diagnostics                                       |
| `iat` / `exp` | Issued-at / expiry                         | Short lifetime (minutes, not hours) — the primary control limiting the blast radius of a leaked access token |

Deliberately **excluded** from the payload: the full Permission set, PII beyond what's needed, and anything that could go stale between issuance and use. Permissions are resolved server-side from the current Role at check-time (§7), not trusted from the token — a Role downgrade takes effect on the next Permission check, not only after the token naturally expires.

**Multi-Organization users** hold one access token per active Organization context, not one token embedding every Organization they belong to. Switching Organizations is an explicit action that exchanges the current token for a newly scoped one — this keeps tokens small and guarantees the `role` claim is never stale relative to a different Organization's membership.

**Signing:** RS256 (asymmetric) is preferred over HS256 (shared secret) even for a single-backend deployment, because it allows the verification key to be distributed safely if the system later splits into multiple services (see [04_ARCHITECTURE.md §12](04_ARCHITECTURE.md#12-scalability), future microservices) and makes key rotation cleaner — a new key pair can be introduced while the old public key continues verifying already-issued, not-yet-expired tokens.

---

## 5. Refresh Token Strategy

Access tokens are intentionally too short-lived to use for a full session; refresh tokens exist to renew them without forcing re-authentication every few minutes — and this is the one place statelessness is deliberately given up, because revocability here matters more than the scaling cost of a lookup on a low-frequency path.

- **Server-side record.** Each refresh token corresponds to a stored session record (hashed token value, device/user-agent fingerprint, creation and last-used timestamps) — never the password's plaintext-adjacent risk, but the same hashing discipline (§6).
- **Rotation on use.** Every refresh exchanges the current refresh token for a new one and immediately invalidates the old one. A session is a chain of single-use tokens, not one long-lived secret reused repeatedly.
- **Reuse detection.** If an already-rotated (invalidated) refresh token is presented again, that's a signal of token theft — the entire token family is revoked and the user is forced to fully re-authenticate, rather than silently accepting the request.
- **Device-bound sessions.** Because each refresh token maps to a session record, a user can see and revoke individual sessions independently (§13) — critical for "log out this device" without affecting others.

---

## 6. Password Hashing

- **bcrypt**, with a cost factor tuned to a target verification time (roughly 200–300ms on production hardware) rather than a fixed constant — the appropriate cost factor rises as hardware gets faster, so it is a value to be periodically re-tuned, not set once and forgotten.
- **Rehash-on-login.** If a successful login is verified against a hash produced with an older, weaker cost factor than the current target, the password is transparently rehashed at the current cost factor as part of that login — security improves for active users automatically, without a forced password reset campaign.
- **Password policy favors length over forced complexity** (current NIST guidance) — a meaningful minimum length outperforms mandatory special-character rules, which mostly train users toward predictable substitutions.
- **Never** logged, never included in Audit Log payloads (§ [02_DATABASE.md §6](02_DATABASE.md#6-audit-logs) explicitly excludes credential material from audit context), never returned in any API response, never transmitted or stored in any reversible form.

---

## 7. Role-Based Access Control

Roles are scoped **per Organization Member**, not globally on the User — the same person can be an Admin in one Organization and a Member in another, because authority is a property of the relationship between a User and an Organization, not of the User in isolation (see [02_DATABASE.md §1](02_DATABASE.md#2-core-entities), Identity & Access).

Roles are composed of explicit, named **Permissions** (e.g., "deals:delete," "settings:manage") rather than being checked by role name in code. This indirection is what makes custom Roles (explicitly Future Scope per [01_PRD.md §11](01_PRD.md#11-future-scope)) an additive change later: a Guard or Service declares the Permission it requires, and how that Permission maps to a Role is configuration, not code it depends on directly. MVP ships a fixed Role set (Admin, Member) mapped to a fixed Permission set — the abstraction exists now specifically so it doesn't need to be retrofitted when custom Roles arrive.

Enforcement happens at two altitudes, deliberately:

- **Coarse-grained, at the Guard** — "does the caller's Role include the Permission this route requires at all." Fast, declarative, applied uniformly.
- **Fine-grained, in the Service** — business rules a Permission check alone can't express, e.g. "only the Deal's owner or an Admin may delete this specific Deal." This lives in the Service layer per [04_ARCHITECTURE.md §4](04_ARCHITECTURE.md#4-backend-architecture), since it's a business rule, not a generic access-control concern.

---

## 8. Organization Ownership

Every authenticated request resolves an **active Organization context**, taken from the access token's `org` claim and cross-checked against a live Organization Member record — not merely trusted because the token says so. A token issued five minutes before a user was removed from an Organization must not still grant access to it; the live membership check is what closes that gap (bounded by access-token lifetime, per §4).

**Ownership is distinct from the Admin Role.** Each Organization has exactly one **Owner** — a designation on the Organization Member record, not simply "the Role with the most Permissions" — who alone can perform irrevocable, account-level actions: transferring ownership, deleting the Organization, and managing billing. Separating Owner from Admin prevents two failure modes: multiple Admins accidentally contending over irreversible actions, and an Organization being left with no one able to manage billing or deletion if the sole Admin departs without transferring the Owner designation first.

**Cross-Organization access is structurally impossible, not just discouraged.** No endpoint accepts a client-supplied Organization ID for the purpose of scoping a data read or write — the active Organization is always derived from the authenticated context. This is the single most important invariant in the entire system; see [02_DATABASE.md §4](02_DATABASE.md#4-multi-tenancy) and [04_ARCHITECTURE.md §9](04_ARCHITECTURE.md#9-security-architecture) for why, and §19 below for what happens when this invariant is violated.

---

## 9. Guards

NestJS Guards are the primary enforcement mechanism for authentication and coarse-grained authorization, applied in a fixed, dependency-ordered sequence:

| Order | Guard                 | Responsibility                                                                                                                                                                    |
| ----- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | **JwtAuthGuard**      | Verifies the access token's signature and expiry; attaches the decoded identity (`sub`, `org`, `role`, `jti`) to the request. Everything downstream depends on this having run.   |
| 2     | **OrganizationGuard** | Resolves the active Organization from the attached identity and confirms live Organization Member status (§8). Rejects if membership has been revoked since the token was issued. |
| 3     | **PermissionsGuard**  | Reads the required-Permission metadata declared on the route and checks it against the caller's Role (§7).                                                                        |

Guards are applied **globally by default**, with an explicit, visible decorator required to mark a route public (§12) — a new endpoint is protected unless someone deliberately opts it out, never the other way around. This ordering matters: each Guard depends on state the previous one attached to the request, and a Guard earlier in the chain rejecting the request short-circuits the rest, so an unauthenticated caller never reaches an Organization or Permission check at all.

---

## 10. Middleware

Middleware runs before routing and before Guards (per [04_ARCHITECTURE.md §4](04_ARCHITECTURE.md#4-backend-architecture)) and is reserved for cross-cutting work that doesn't need route metadata or NestJS's dependency injection context the way Guards do:

- **Rate-limiting middleware** — applied with tighter limits specifically on `/auth/*` routes (login, register, password-reset request) than on the API generally, since these are the routes brute-force and credential-stuffing attacks target directly. This is a deliberate first line of defense that runs _before_ any token verification work is spent on a request that's likely abusive.
- **Correlation-ID middleware** — assigns a request ID used for log tracing and, for authentication events specifically, ties Audit Log entries back to the request that produced them.
- **Token extraction is kept out of Middleware.** Parsing the `Authorization` header happens in `JwtAuthGuard`, not Middleware — verification failures need NestJS's exception-filter and DI context to produce a proper, consistent error response, which Middleware is not well suited for.

---

## 11. Request Lifecycle

End to end, a protected request passes through every layer above in one fixed order:

```
Client
  │
  ▼
Rate-limit Middleware        (blunt abuse before real work begins)
  │
  ▼
Correlation-ID Middleware
  │
  ▼
JwtAuthGuard                 (who: verify signature + expiry)
  │
  ▼
OrganizationGuard             (which tenant: resolve + verify live membership)
  │
  ▼
PermissionsGuard                (coarse what: required Permission present?)
  │
  ▼
Validation pipe                  (is the request body well-formed?)
  │
  ▼
Controller                        (translate HTTP ↔ Service call)
  │
  ▼
Service                            (fine-grained what: business-rule checks)
  │
  ▼
Repository                          (Organization-scoped data access)
  │
  ▼
Response
```

The key property this ordering guarantees: **authentication happens once, near the edge; authorization happens repeatedly, with increasing specificity, the deeper the request goes.** A request that is definitely denied at the Guard layer never reaches business logic or the database at all — the cheapest checks run first.

---

## 12. Protected Routes

The default posture is that **every route requires a valid access token, a resolved Organization, and the relevant Permission** unless explicitly declared otherwise. The public surface is deliberately small and enumerable:

- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/password-reset/request`
- `POST /auth/password-reset/confirm`
- `GET /auth/verify-email/:token`
- `GET /health`

Every other route — every CRM feature module, Developer Mode, and AI endpoint — sits behind at least `JwtAuthGuard` and `OrganizationGuard`, with `PermissionsGuard` added wherever the action isn't universally available to any Organization Member.

**API Key-authenticated requests** (external integrations, per [02_DATABASE.md §1](02_DATABASE.md#2-core-entities)) follow a parallel path — an `ApiKeyGuard` in place of `JwtAuthGuard` — but resolve to the exact same internal shape (an Organization and a Permission subset) before reaching `PermissionsGuard`. Downstream Guards, Services, and Repositories never need to know whether a request arrived via a user session or an API key.

---

## 13. Session Security

"Session" refers to the refresh-token-backed logical session established at login (§5), not a server-side store for the access token itself.

- **Per-login session records.** Each login creates a distinct session (hashed refresh token, device/user-agent fingerprint, creation IP, last-used timestamp), independently listable and revocable — the foundation of a "manage your active sessions" settings screen.
- **Dual timeouts.** Sessions expire on an absolute lifetime (e.g., 30 days from creation) regardless of activity, _and_ on inactivity (e.g., 14 days since last use) — whichever comes first. Both are enforced by checking the session record's timestamps at refresh time, not by the access token alone.
- **Step-up authentication for sensitive actions.** Changing a password, changing the account email, revoking other sessions, or deleting an Organization require re-proving identity (re-entering the current password) or a freshly issued access token, not merely "any currently valid session." This limits what a stolen-but-not-yet-expired access token can actually accomplish.

---

## 14. Logout Strategy

- **Single-session logout** revokes that session's refresh token server-side (its record is invalidated). The current access token remains technically valid until it naturally expires — this is the accepted, explicitly named tradeoff of short-lived stateless access tokens (§4): the exposure window is small (minutes) by construction, rather than hidden or assumed away.
- **"Log out everywhere"** revokes every session (every refresh token) belonging to the User, used after a suspected compromise and triggered automatically by a password reset (§15).
- **Client-side clearing** of both tokens happens on logout regardless of server-side outcome — defense in depth, not a substitute for server-side revocation.
- Both logout actions produce an Audit Log entry (§6 / [02_DATABASE.md §6](02_DATABASE.md#6-audit-logs)).

---

## 15. Password Reset

```
Request reset (submit email)
        │
        ▼
Always return a generic success response
(regardless of whether the email exists — prevents enumeration)
        │
        ▼
If the email exists: generate a single-use, short-lived,
hashed reset token; email a link containing the raw token
        │
        ▼
User submits new password + token
        │
        ▼
Validate token: exists, unexpired, unused
        │
        ▼
Hash and store the new password
        │
        ▼
Mark the token used (cannot be replayed)
        │
        ▼
Revoke ALL existing sessions for this User
        │
        ▼
Audit Log: "password reset"
```

Revoking every session on a successful reset is deliberate: a password reset is frequently a _response_ to suspected compromise, so any session that predates it — including one an attacker may hold — is treated as untrusted going forward, not grandfathered in.

---

## 16. Email Verification

A verification token is issued at registration (§2): single-use, longer-lived than a password reset token (24–48 hours), and resendable if it expires unused.

Unverified users can log in and use the product's core functionality — verification is not a login gate, to keep signup friction low — but a defined set of higher-risk or abuse-prone actions require a verified email first: inviting other members into an Organization, sending AI-drafted outbound communication, creating API keys, and billing changes. This mirrors the "AI-generated content requires explicit, gated user action" posture already established in [01_PRD.md's functional requirements](01_PRD.md#12-functional-requirements).

**Changing the account email re-triggers verification** for the new address before it becomes the account's authoritative login/recovery email — otherwise, an attacker with a stolen but active session could quietly redirect password-reset delivery to an email they control.

---

## 17. Future OAuth Support

Note: [01_PRD.md's MVP Scope](01_PRD.md#10-mvp-scope) lists OAuth alongside email/password as part of MVP auth. This architecture is written provider-agnostic specifically so that whether OAuth lands in MVP or shortly after, it is an **additive extension of the identity model below, not a redesign of it**.

- A User may have zero or more linked OAuth identities (provider + provider-issued user ID) in addition to, or instead of, a password credential. The core `User` entity, Organization Member, Role, session, and token model (§4–§13) are entirely unchanged by adding a provider.
- **Account linking is conservative by default.** An OAuth sign-in is only auto-linked to an existing User by matching email when the _provider itself_ asserts that email as verified — never on an unverified claim, which would otherwise open an account-takeover path (register the victim's email unverified at the OAuth provider, then "link" into their existing AgentCRM account).
- Once authenticated via an OAuth provider, the rest of the pipeline — Organization context resolution, JWT issuance, Guards, RBAC — proceeds identically to the password login path (§3–§9). Only the _first_ step (how identity was proven) differs; everything downstream is provider-agnostic by construction.
- Supported providers (Google, GitHub, Microsoft, or others) are a configuration and UI concern, not an architectural one — this is what "additive" means in practice.

---

## 18. Security Best Practices

- **Token storage on the client:** refresh tokens are stored in an `httpOnly`, `Secure`, `SameSite` cookie — never accessible to JavaScript, which removes them from the XSS attack surface entirely. Access tokens, being short-lived, are held in memory on the client rather than `localStorage`, minimizing the window in which an XSS bug could exfiltrate one.
- **HTTPS and HSTS everywhere**, no exceptions for internal or "trusted" traffic, per [04_ARCHITECTURE.md §9](04_ARCHITECTURE.md#9-security-architecture).
- **CSRF protection** wherever cookies are in play: `SameSite` cookie attributes plus a double-submit or synchronizer token pattern on state-changing requests.
- **Minimal, non-stale JWT payloads** (§4) — Permissions are resolved server-side at check-time, never trusted from a token, closing off stale-privilege windows after a Role change.
- **Constant-time comparison** for any secret-equality check (token hashes, reset tokens) to avoid timing side-channels.
- **Key management:** JWT signing keys are environment-provided secrets, rotated periodically, never committed — consistent with [02_DATABASE.md §10](02_DATABASE.md#10-security) and [04_ARCHITECTURE.md §9](04_ARCHITECTURE.md#9-security-architecture).
- **No hand-rolled cryptography** — bcrypt and standard, actively maintained JWT libraries only.
- **Aggressive rate limiting and progressive backoff/lockout** specifically on authentication endpoints (§10), independent of general API rate limiting.
- **Generic, identical error responses** for every authentication failure mode (§3, §19) — the caller can never distinguish "wrong password" from "no such account."

---

## 19. Common Security Mistakes

These are named explicitly because they are the failure modes this architecture is specifically designed to make structurally difficult, not merely discouraged by convention:

- **Storing passwords in any reversible form.** Only a one-way bcrypt hash is ever persisted.
- **Trusting a client-supplied Organization ID for data access.** The single most common vulnerability class in multi-tenant systems — this design derives the active Organization from the authenticated context exclusively (§8), never from request parameters or body fields.
- **Embedding Permissions in the JWT and trusting them as current.** Creates a stale-privilege window after any Role downgrade; this design re-resolves Permissions server-side on every check (§4, §7).
- **Long-lived access tokens "for convenience."** Removes the ability to react quickly to a compromised token; this design keeps access tokens short and puts revocability where it belongs — the refresh token layer (§5).
- **Refresh tokens without rotation or reuse detection.** A single leaked refresh token becomes valid indefinitely; rotation-on-use plus reuse detection (§5) turns a leaked-and-reused token into an alarm, not a silent compromise.
- **Differentiated login error messages** ("no such user" vs. "wrong password") enabling account enumeration — this design returns one generic failure for both (§3, §18).
- **Failing to revoke sessions on password reset**, leaving a session an attacker may already hold alive after the "fix" — this design revokes everything on reset by default (§15).
- **Enforcing authorization only in the frontend.** The UI hiding a button is not access control; every check in this document is enforced server-side, in Guards and Services, regardless of what the client displays.
- **Skipping rate limiting on authentication endpoints specifically**, leaving them open to brute force even when the rest of the API is protected (§10, §18).

---

## 20. Why This Architecture Was Chosen

Every major decision above traces back to a small set of constraints AgentCRM cannot compromise on, given what it is:

- **Stateless JWT access tokens** exist because [04_ARCHITECTURE.md §12](04_ARCHITECTURE.md#12-scalability) commits to horizontal scaling without a shared session store — authentication couldn't be the one subsystem that quietly reintroduces server affinity.
- **Refresh tokens are the one deliberate exception to statelessness** because revocability has to exist _somewhere_ — the alternative (fully stateless everything) makes "log this user out" or "this token was stolen" architecturally impossible to act on. Reintroducing state only at the refresh layer, not the access layer, keeps the hot path (every request) fast while keeping the cold path (occasional refresh) revocable.
- **Organization-scoped RBAC, not global RBAC**, exists because AgentCRM's entire value proposition is multi-tenant isolation ([02_DATABASE.md §1](02_DATABASE.md#1-database-philosophy)) — an authorization model that didn't scope Roles per Organization would contradict the product's core premise on day one.
- **Layered Guards mirroring the layered backend** (Middleware → Guards → Controller → Service → Repository, [04_ARCHITECTURE.md §4](04_ARCHITECTURE.md#4-backend-architecture)) exist so authentication and authorization follow the same "each layer has exactly one job" discipline as the rest of the system, rather than being a special case bolted on separately.
- **Permission-based, not role-name-based, checks** exist because custom Roles are explicit Future Scope ([01_PRD.md §11](01_PRD.md#11-future-scope)) — building the indirection now is cheaper than retrofitting it once real Organizations depend on the fixed Admin/Member split.
- **Boring, standard primitives (JWT, bcrypt) over anything novel** exist because AgentCRM is a starter kit developers will fork and be held responsible for — the security of a fork should rest on well-understood, widely audited mechanisms, not on this document having invented something clever.

Taken together, this is an architecture optimized for the specific thing AgentCRM is: a multi-tenant system where "which Organization" is asked as often as "which user," where AI agents must never hold more authority than the human directing them, and where a developer forking this code should be able to trust the auth foundation without having to re-derive why any of it works this way.
