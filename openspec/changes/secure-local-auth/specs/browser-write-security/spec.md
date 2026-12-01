# Browser Write Security

## Purpose

Protect authentication and plant changes from unwanted requests initiated through a user's browser.

## ADDED Requirements

### Requirement: Protected browser writes
The system SHALL protect browser-initiated state-changing requests against cross-site request forgery, including authentication actions, JSON requests, and multipart uploads.

#### Scenario: Legitimate plant update
- **GIVEN** a signed-in user is using the PlantKeeper site
- **WHEN** the user submits a plant update
- **THEN** the system accepts the request when its CSRF protection is valid

#### Scenario: Legitimate photo upload
- **GIVEN** a signed-in user is using the PlantKeeper site
- **WHEN** the user uploads a photo with valid CSRF protection
- **THEN** the upload proceeds normally

### Requirement: Read requests do not change state
The system SHALL NOT perform application data changes in response to ordinary read requests.

#### Scenario: View a plant
- **WHEN** a signed-in user requests plant details
- **THEN** the system returns the details without modifying plant data

### Requirement: Browser write security edge cases
The system SHALL reject forged or unverifiable browser write requests without performing the requested action.

#### Scenario: Cross-site write
- **WHEN** a different website attempts to submit a plant update using a user's session
- **THEN** the system rejects the request without changing plant data

#### Scenario: Missing or invalid CSRF protection
- **WHEN** a write request is missing required CSRF protection or provides an invalid value
- **THEN** the system rejects the request without changing data
