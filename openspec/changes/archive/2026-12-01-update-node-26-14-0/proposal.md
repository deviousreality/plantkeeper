# Proposal

## Why

PlantKeeper's documented Node.js prerequisite and dependency versions do not establish support for the requested Node.js 26.14.0 runtime. The application and its native dependencies need a verified, reproducible upgrade path.

## What Changes

- **BREAKING**: Set Node.js 26.14.0 as the development and deployment baseline and declare support for the Node 26 line starting at 26.14.0.
- Audit and update dependencies and the npm lockfile as needed for Node 26 compatibility, including native modules and the Nuxt, Vue, and test toolchains.
- Update setup documentation and runtime version configuration; validate installation, application behavior, and existing development workflows on Node 26.14.0.

## Capabilities

### New Capabilities

- `node-runtime-compatibility`: Reproducible installation and operation of PlantKeeper on the supported Node.js 26 runtime.

### Modified Capabilities

None.

## Impact

- Runtime configuration, `package.json`, `package-lock.json`, and developer setup documentation.
- Application, build, and test dependencies, particularly `better-sqlite3` and `sharp`, which contain native code.
- Local development and deployment environments must use a supported Node version. No intentional API, database schema, or user-facing feature changes are included.
