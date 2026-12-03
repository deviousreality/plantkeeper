# Design

## Context

The Nuxt 3 application is client-rendered and uses Nitro, a single PM2 process, and SQLite. Its current custom authentication uses bcrypt passwords and revocable database sessions. Plant records carry a numeric creator ID, but current endpoints inconsistently scope access to that ID; the care-action POST does not authenticate. There is no email delivery service.

## Goals / Non-Goals

**Goals:**
- Use maintained, self-hosted authentication while retaining SQLite and server-side authorization.
- Make the agreed shared-edit and creator-only-delete policy consistent across plant-related APIs.
- Support secure administration and deployment without requiring another database, an external identity provider, or email delivery.

**Non-Goals:**
- Migrate existing accounts, passwords, sessions, or plant data automatically.
- Add general-purpose plant roles, public hosting, MFA, social login, email verification, or email-based recovery.
- Replace PM2 or implement a full administrator user-management suite.

## Decisions

### Integrate Better Auth directly with Nuxt 3 and SQLite

Mount Better Auth's Nitro handler and use its Vue client and username plugin; enable username/password registration and sign-in with an email address that is explicitly unverified. Use the existing SQLite database connection and the project's migrations rather than adding an ORM or another service. Select and verify a Better Auth version compatible with the project's Nuxt, Node, and SQLite versions; the current Nuxt module targets Nuxt 4, so it is not assumed to be compatible. Provision and protect a random persistent authentication secret and the explicit trusted HTTPS origin.

Keep one server-side `requireAuth` boundary for protected application routes, backed by Better Auth session verification rather than the legacy cookie. Adapt the client auth state and middleware to the new API. Remove or block legacy auth endpoints so they cannot bypass the new policy. Do not rely on client route guards for authorization.

Plant data still needs a stable creator identity. Evaluate Better Auth's numeric ID generation against the chosen SQLite adapter and its runtime types; otherwise use an explicit stable mapping. Do not convert an ID with an unsafe or lossy cast. A login session identifies a user; its identifier must remain stable for creator-only deletion.

Use a separate numeric creator table linked to Better Auth's string user IDs. Rebuild the plant ownership foreign key while retaining existing plant and legacy creator IDs; legacy accounts are not automatically linked to new authentication identities. Because SQLite requires foreign-key enforcement to be disabled outside the rebuild transaction, check for existing violations first, rebuild atomically, verify foreign keys before commit, and restore enforcement afterward. Abort without changing the database if existing violations are found. Preserve existing plant indexes and triggers, and reject rollback when new authentication identities would lose their creator mappings.

The new authentication system must be activated only against a fresh database. Existing databases and their legacy owners are retained for backup and rollback, not linked to new accounts or used as the new shared collection. Require an explicit fresh-database initialization and fail closed if an operator attempts to enable the new authentication system on a legacy database.

Alternative: keep the bespoke session system. Better Auth reduces custom authentication code and provides maintained sessions and rate limiting, though integration and schema work remain.

### Passwords and throttling

Use an operator-controlled minimum length with a default of eight characters, validate configuration at startup, and enforce the same policy for registration, password change, and administrator resets. Expose the configured minimum to the registration and password-change UI; server validation is authoritative. Permit long passphrases, whitespace, and Unicode; do not silently truncate. Check passwords against a locally available common-password blocklist, without requiring an external service. Raising the minimum applies to newly set passwords, not existing sign-ins. Better Auth uses scrypt by default; verify its cost against current guidance and available server resources, and choose a supported memory-hard configuration if needed.

Configure the actual username sign-in route for ten requests per client IP per fifteen minutes, returning a retry indication. Better Auth limits requests, not only failed attempts, so successful attempts count too. Use SQLite-backed rate-limit storage and test concurrent requests and restart persistence. The proxy must replace or sanitize client-supplied forwarding headers, and Better Auth must trust only the actual proxy; do not assume an untrusted forwarded IP is genuine. A single shared IP can temporarily affect multiple users.

The Nitro authentication entry point must pass every request through `createProxyAuthRequest` before invoking Better Auth. That boundary accepts only loopback peers and requires a single valid `X-PlantKeeper-Client-IP` header; Caddy must overwrite that header with its connection's `{remote_host}`, never forward a client-supplied value. Nitro must bind to loopback. Local processes able to connect to the Nitro port are part of the trusted host boundary. This proxy boundary is not active until the new handler is mounted.

Password verification can overlap a reset performed by a separate console process. Before releasing a successful username sign-in response, the authentication boundary must recheck the account's password hash against the value observed before verification. If it changed, the boundary must revoke the just-created session and reject the response. The check and conditional revocation must be serialized with the reset transaction, and no alternate sign-in route or direct authentication API may bypass the boundary.

Better Auth's password-change handler can also overlap a reset and overwrite the reset credential after verifying the old password. Do not expose that handler. An application endpoint must authenticate the session and enforce CSRF, then use an atomic password-change operation that rechecks both the current credential hash and the live session inside the update transaction. Clear the must-change state in that same transaction; an intervening reset causes the change to fail.

Alternative: in-memory throttling is simpler but resets with PM2 restarts and would not generalize to multiple processes.

### Shared plants with immutable creator attribution

All authenticated users can list, read, and update any plant and its associated care, schedule, propagation, personal-plant, and photo data. The creator ID is assigned by the server on creation and is never replaced by the editor's ID during updates. Delete a plant only when the authenticated user is its original creator, regardless of administrator status; deletion of related data as part of editing remains available to authenticated users.

Audit every plant-related read and write rather than changing only the main plant endpoint. In particular, guard `server/api/plants/[id]/care.post.ts` and enforce authentication before any write. Centralize reusable policy checks where practical and retain prepared statements. Apply the same rules in the UI and on the server; server authorization remains decisive.

Alternative: creator-only editing conflicts with the requested shared collection. Removing creator information would make the requested deletion policy unenforceable.

### CSRF protection across authentication and application routes

Serve the SPA and API from one explicit HTTPS origin. The authentication HTTP boundary requires this exact configured Origin on every exposed POST, in addition to Better Auth's own protections. For the existing Nitro API, use a session-bound synchronizer token on unsafe browser requests, including multipart uploads, with trusted-origin validation and SameSite cookies as defense in depth. Reject missing or invalid protections before mutation and do not allow state-changing GET requests. Do not assume CORS or SameSite alone prevents CSRF.

The token delivery and client request helper must cover all write call sites, including photo uploads, without leaking tokens in URLs or logs. Direct server-side calls into authentication APIs do not automatically inherit HTTP handler CSRF or rate-limit checks.

Alternative: origin or Fetch Metadata checks alone are simpler, but a session-bound token provides an explicit application-wide contract for supported browser clients.

### Recovery through a narrow administrator capability

Bootstrap the first administrator through a trusted server-console procedure, never through self-registration or an unverified email match. Use Better Auth's administrator capabilities with least-privilege permissions and expose only operations necessary for recovery. Block or wrap raw administrative password-setting routes so that even an administrator cannot bypass the recovery policy; do not expose generic role changes or impersonation. Provide both a protected screen and a console command that invoke the same recovery policy.

An administrator verifies the requester's identity out of band and securely conveys a temporary password. The reset must set a durable must-change-password state, invalidate all prior sessions, and restrict the newly authenticated session to password change and logout until the user completes the change. Enforce this restriction on the server, including direct application and authentication routes, not only in the UI. Ensure failures or partial operations fail closed; verify transaction or equivalent recovery semantics rather than assuming separate password and session operations are atomic. Disable session caching or otherwise ensure reset and revocation are observed immediately.

Prompt for console passwords without echo; do not pass them as command arguments, record them in logs, or return them after submission. The console path must also recover an administrator account when no administrator session is available. Require a current password for normal user-initiated password changes.

Alternative: email reset is unavailable without an email service; a console-only process is smaller but does not satisfy the requested administrator screen.

### HTTPS and PM2 deployment

Use Caddy as the LAN-facing TLS reverse proxy with an internal CA; install its root certificate on every authorized client and protect the CA private key. Use a stable local hostname, persistent Caddy storage, and a loopback-only Nitro listener so clients cannot bypass the proxy. Retain a single PM2-managed production instance with persistent SQLite data and securely provisioned environment variables. Document how to start, restart, verify, and back up the application and CA, and how to diagnose certificate trust.

Alternative: HTTP on the LAN exposes credentials and cookies; public certificate issuance requires domain and DNS infrastructure not selected for this deployment.

## Risks / Trade-offs

- Eight-character passwords are weaker than OWASP's recommendation for password-only authentication; support long passphrases, throttling, and a local blocklist.
- Open registration allows anyone on the LAN to create an account and edit shared plants; restrict network access and communicate this trust model.
- Unverified email addresses are not evidence of identity and must not grant privileges or enable recovery.
- A local CA requires trust installation on each device; protect and back up its private key and distribute only the public root certificate.
- A shared IP can cause legitimate users to hit the same login limit; document the retry behavior and tune deliberately if needed.
- A reset flow can be bypassed if any auth endpoint or cached session ignores the must-change state; test direct requests and fail closed.
- A new auth schema and IDs can break existing ownership links; use a fresh database or explicitly designed migration and verify creator attribution.

## Migration Plan

1. Back up the existing database and deployment configuration. Do not overwrite or reset it automatically.
2. Deploy a new database with the application and Better Auth schemas, bootstrap an administrator securely, and configure the secret, origin, password policy, PM2, and Caddy.
3. Install the local CA certificate on clients and verify HTTPS, session handling, shared editing, creator-only deletion, CSRF, throttling, and both reset paths.
4. Keep the prior application and backup for rollback; restoring them restores their prior security behavior and sessions. Explicit operator action is required before replacing existing data.
