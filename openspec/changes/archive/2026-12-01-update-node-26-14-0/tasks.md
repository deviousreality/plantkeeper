# Tasks

## 1. Establish compatibility baseline

- [x] 1.1 Record the active Node and npm versions and baseline results for tests, type checking, lint, and build; distinguish existing failures from upgrade regressions.
- [x] 1.2 Audit direct and resolved package engine requirements, peer dependencies, and upstream Node 26 support, including better-sqlite3, sharp, Nuxt, Vue, and the test toolchain; record the compatible package choices and any native build prerequisites.

## 2. Update runtime and dependencies

- [x] 2.1 Set `.nvmrc` to `26.14.0`, declare `>=26.14.0 <27` in the package engine, and align Node type definitions; verify all runtime declarations agree.
- [x] 2.2 Update the compatibility-dependent packages and regenerate the npm lockfile under Node 26.14.0; verify a clean `npm ci` in an isolated checkout without bypassing engine or peer conflicts.
- [x] 2.3 Update README and contributor setup instructions for the supported runtime and any necessary native build prerequisites; verify the documented setup matches the manifest and lockfile.
- [x] 2.4 Resolve upgrade-caused application or toolchain incompatibilities and add focused regression tests where behavior changes; verify each affected test passes.

## 3. Integration verification

- [x] 3.1 On Node 26.14.0 in the isolated checkout, run `npm run test -- --run`, `npm run typecheck`, `npm run lint`, and `npm run build`; require successful results and report any pre-existing blockers separately.
- [x] 3.2 Start the production build against a disposable database and verify authentication, representative plant and photo operations, actual SQLite access, and image processing; confirm startup and operations succeed without touching real user data.
