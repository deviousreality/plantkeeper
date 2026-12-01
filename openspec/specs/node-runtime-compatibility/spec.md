# node-runtime-compatibility Specification

## Purpose

Ensure developers and operators can install and run PlantKeeper reliably on its supported Node.js runtime.

## Requirements

### Requirement: Supported runtime is documented
The project SHALL identify Node.js 26.14.0 as its baseline and declare support for Node.js versions from 26.14.0 up to, but not including, 27.0.0.

#### Scenario: Developer checks the runtime prerequisite
- **WHEN** a developer follows the setup instructions
- **THEN** the documented prerequisite and runtime configuration identify the supported Node.js versions consistently

### Requirement: Reproducible installation
The project SHALL provide a lockfile that permits a clean npm installation on Node.js 26.14.0.

#### Scenario: Developer installs from the lockfile
- **WHEN** a developer runs `npm ci` in a clean checkout using Node.js 26.14.0
- **THEN** installation completes successfully, including required native dependencies

### Requirement: Existing workflows remain functional
PlantKeeper SHALL retain its existing application and development workflows on Node.js 26.14.0.

#### Scenario: Developer validates the project
- **WHEN** a developer runs the tests, type check, lint, and production build on Node.js 26.14.0
- **THEN** each command succeeds

#### Scenario: User runs the application
- **WHEN** a user starts the application on Node.js 26.14.0 and uses its existing plant management workflows
- **THEN** the application starts and those workflows remain available
