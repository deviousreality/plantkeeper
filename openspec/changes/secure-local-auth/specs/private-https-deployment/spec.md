# Private HTTPS Deployment

## Purpose

Provide a manageable private-network deployment that protects credentials and session cookies in transit.

## ADDED Requirements

### Requirement: Private-network HTTPS
The deployment SHALL provide HTTPS for the private-network hostname using a certificate trusted by authorized client devices.

#### Scenario: Connect from a trusted device
- **GIVEN** a device trusts the deployment's local certificate authority
- **WHEN** a user opens the configured HTTPS address
- **THEN** the browser establishes a trusted encrypted connection

### Requirement: Protected application listener
The deployment SHALL expose the application server only to the local reverse proxy, not directly to the private network.

#### Scenario: Access through the proxy
- **WHEN** a user connects to the private-network address
- **THEN** the reverse proxy forwards the request to the local application server

### Requirement: Persistent application process
The deployment SHALL support a single application instance managed by PM2 with production configuration and persistent data.

#### Scenario: Application restart
- **WHEN** PM2 restarts the application
- **THEN** the application resumes with its configured database and authentication settings

### Requirement: Deployment edge cases
The deployment documentation SHALL describe client certificate trust, CA private-key protection, and how to diagnose trust or configuration failures.

#### Scenario: Device does not trust the local CA
- **WHEN** a device without the local CA certificate opens the site
- **THEN** the browser reports an untrusted connection rather than silently bypassing validation
