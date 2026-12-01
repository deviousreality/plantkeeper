# Proposal

## Why

PlantKeeper's private-network deployment needs a maintained authentication foundation and consistent protections for shared plant data. Its current authentication, browser-write protections, account recovery, and plant access rules do not yet provide the agreed behavior.

## What Changes

- Replace the custom login and session implementation with self-hosted Better Auth using SQLite, username/password sign-in, and unverified registration email addresses.
- Throttle login attempts and introduce a configurable password minimum, defaulting to eight characters.
- Protect browser-initiated writes against CSRF, require authentication for plant care actions, and consistently enforce the shared-plant access policy.
- Allow signed-in users to view and edit all plants while preserving the original creator as the only user allowed to delete each plant.
- Provide administrator-assisted password resets through a protected screen and a server-console command, with session revocation and a required password change.
- Document a private-network HTTPS deployment using Caddy and PM2, including local certificate trust and a loopback-only application listener.
- **BREAKING** Authentication endpoints and sessions change; existing accounts and data need not be migrated. A fresh start must still be explicit and must never silently erase an existing database.
- **BREAKING** Plant visibility and editing change from creator-scoped behavior to a shared collection; deletion remains creator-only.

## Capabilities

### New Capabilities

- `user-authentication`: Registration, username/password sign-in, session management, configurable password policy, and login throttling.
- `admin-password-recovery`: Administrator-assisted account recovery through a protected screen and a server-console command.
- `shared-plant-access`: Shared plant visibility and editing, authenticated care actions, and creator-only plant deletion.
- `browser-write-security`: CSRF protection for browser-initiated state changes.
- `private-https-deployment`: Private-network HTTPS, certificate trust, and application process deployment.

### Modified Capabilities

None.

## Impact

- Nuxt authentication pages, composables, middleware, Nitro routes, session guards, and SQLite authentication schema and migrations.
- Plant and related-resource APIs, care actions, creator attribution, and corresponding user-facing views.
- New Better Auth dependency and administrator recovery operations; no email delivery or external identity service is required.
- Caddy, local CA distribution, PM2 configuration and deployment documentation, and security-focused integration tests.
