# Tasks

## 1. Authentication Foundation

- [x] 1.1 Select a Better Auth version compatible with the project's Node, Nuxt, and SQLite versions; add the dependency and verify installation and type checking.
- [x] 1.2 Add the Better Auth SQLite schema through the existing migration system, preserving existing databases unless an operator explicitly chooses a fresh start; verify fresh initialization and non-destructive behavior against a disposable existing database.
- [x] 1.3 Configure username/password authentication, a persistent secret, trusted origin, and secure cookies; verify registration and case-insensitive sign-in without email delivery.
- [x] 1.4 Integrate the server session guard, client auth state, and route middleware; verify protected requests, logout, and invalid sessions, and confirm legacy authentication routes cannot bypass the new policy.
- [x] 1.5 Establish a stable mapping between authentication identities and numeric plant creator IDs; verify creator identity remains consistent across sessions and application restarts.

## 2. Password Policy and Login Throttling

- [x] 2.1 Implement and expose the operator-configurable password minimum with default eight and startup validation; test registration, password change, invalid configuration, and raising the minimum without blocking existing sign-ins.
- [x] 2.2 Permit long Unicode passphrases without truncation and apply an offline common-password blocklist; test accepted and rejected inputs and verify the selected password hashing parameters.
- [x] 2.3 Configure persistent limits for the actual username sign-in route and trusted client-IP handling; test ten requests per fifteen minutes, retry information, concurrent attempts, spoofed forwarding headers, and restart persistence.
- [ ] 2.4 Update authentication UI guidance and operator documentation for password configuration, the unverified email model, and rate-limit behavior; verify displayed rules match server enforcement.

## 3. Shared Plant Access

- [x] 3.1 Update plant list and detail access for all authenticated users; test cross-user visibility and unauthenticated denial.
- [x] 3.2 Update plant creation and editing so every authenticated user can edit while creator identity remains unchanged; test cross-user updates and attempts to supply a different creator.
- [x] 3.3 Enforce creator-only plant deletion and update the UI accordingly; test creator deletion and non-creator denial, including administrator attempts.
- [x] 3.4 Align care actions, schedules, personal records, propagation, photos, and other plant-related routes with shared access; test cross-user edits and unauthenticated denial, including the care-action POST.
- [x] 3.5 Update shared-collection documentation and verify the documented visibility, edit, and deletion rules match the UI and API.

## 4. Browser Write Security

- [x] 4.1 Add session-bound CSRF token issuance and validation for application write routes, retaining Better Auth's protection for its own routes; test valid, missing, invalid, and cross-origin requests.
- [x] 4.2 Send CSRF protection from every application write client, including multipart photo uploads; verify legitimate writes and uploads succeed and forged requests cannot change data.
- [ ] 4.3 Audit read routes and trusted-origin/CORS settings for state-changing GETs or CSRF bypasses; verify read requests do not mutate data and unsafe browser requests fail closed.

## 5. Administrator Recovery

- [x] 5.1 Add an operator-only administrator bootstrap and narrow recovery permissions; test that self-registration, unverified emails, ordinary users, and direct admin routes cannot grant or bypass privileges.
- [x] 5.2 Implement a shared reset operation with durable must-change state and session invalidation; test old sessions, partial failures, retries, and immediate revocation without stale session caching.
- [x] 5.3 Add the protected administrator reset screen and force a password change before normal access; test direct application and authentication route bypass attempts and successful completion.
- [x] 5.4 Add the server-console reset path, including recovery of an administrator account, with hidden password input; test that neither arguments nor logs expose passwords.
- [x] 5.5 Document identity verification, temporary-password delivery, bootstrap, reset, and recovery procedures; verify the documented console workflow on a disposable database.

## 6. Private HTTPS Deployment

- [ ] 6.1 Document and configure Caddy with a persistent local CA and a stable private hostname; verify trusted HTTPS from a client and a trust error from an untrusted client.
- [ ] 6.2 Configure the Nitro listener for loopback and document a single production PM2 instance, secrets, database persistence, and restart behavior; verify the backend is unreachable from the LAN and survives a restart.
- [ ] 6.3 Document CA key protection, client trust installation, backups, fresh-start safeguards, and rollback; verify the documented steps against a disposable deployment.

## 7. End-to-End Validation

- [ ] 7.1 Run focused authentication, recovery, authorization, CSRF, and deployment integration tests; verify cross-user edit followed by creator-only deletion and reset-session revocation.
- [ ] 7.2 Run the project typecheck and relevant existing test suite; record and address any regressions introduced by the change.
