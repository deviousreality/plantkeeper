# Design

## Context

See the proposal for motivation. The manifest pins most direct dependencies, including Nuxt 3.17.5, better-sqlite3 12.0.0, sharp 0.34.3, and Node 24 type definitions. The README currently lists Node 18 or newer; the existing `.nvmrc` is empty. The repository uses an npm lockfile and has no GitHub Actions workflow to update.

## Goals / Non-Goals

**Goals:**

- Make the intended runtime and npm-based installation reproducible.
- Resolve compatibility as a coordinated dependency set without changing application behavior.
- Validate native bindings and production operation as well as static checks.

**Non-Goals:**

- Upgrade every package merely to obtain the newest release or migrate to Nuxt 4.
- Change product features, public APIs, or the database schema.
- Promise compatibility with Node versions outside the declared range.

## Decisions

1. **Pin the baseline, declare the supported major.** Put `26.14.0` in `.nvmrc`, set the package engine range to `>=26.14.0 <27`, align Node type definitions to the Node 26 line, and update setup documentation. The version manager pin makes the validated runtime explicit, while the engine range allows later Node 26 releases. An exact engine pin would unnecessarily prevent patch updates; an open-ended range would imply support for untested major versions.
2. **Update dependencies based on evidence.** Inspect direct and resolved dependency engine ranges, peer dependencies, release notes, and native module support. Update the smallest compatible set, keeping coupled packages such as Vitest and its UI/coverage packages aligned, and regenerate `package-lock.json` with the chosen Node/npm toolchain. Do not ignore engine or peer conflicts to force an install. A blanket latest-version upgrade would introduce unrelated migrations and regressions.
3. **Validate in an isolated clean checkout.** Run `npm ci` with Node 26.14.0 in a disposable checkout or worktree so npm does not replace a shared `node_modules`. Run the test suite, type check, lint, and production build; start the built application against a disposable database and smoke-test authentication and representative plant and photo operations. Verify SQLite and image processing actually execute, not merely that the modules install. Use the existing tests and add targeted regression tests only if compatibility fixes introduce behavior needing coverage. A successful install alone would not reveal runtime or native binding failures.
4. **Preserve application data.** Use the existing test database and an isolated database for smoke checks; do not run reset or migration commands against a real deployment database. No migration is expected for a runtime-only change.

## Risks / Trade-offs

- **Native module availability or ABI changes** -> Select versions supporting Node 26 on supported deployment platforms; verify a clean installation and actual database and image operations. Document any source-build prerequisites instead of assuming prebuilt binaries exist.
- **Peer or framework incompatibilities** -> Upgrade related packages as a compatible group, consult upstream support information, and validate the existing Nuxt/Vue workflows.
- **Existing unrelated check failures** -> Record the baseline separately; do not mask failures or claim the upgrade is verified while required checks fail.
- **Later Node 26 releases are not individually tested here** -> The engine range permits the supported major, but the acceptance run is explicitly on 26.14.0.

## Migration Plan

1. Record the current runtime and dependency/check baseline; preserve existing local changes and data.
2. Update runtime metadata, compatible dependencies, lockfile, and setup documentation. Reinstall and verify in isolation on Node 26.14.0.
3. Deploy the verified build with Node 26.14.0 and verify startup and representative operations against a safe environment.
4. If deployment fails, restore the previous application build, manifest and lockfile, and its prior Node runtime together; restore data from backup only if data changes require it.
