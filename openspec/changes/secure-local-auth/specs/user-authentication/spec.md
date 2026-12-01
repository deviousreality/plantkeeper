# User Authentication

## Purpose

Allow private-network users to register, sign in, and manage authenticated sessions with protections against password guessing.

## ADDED Requirements

### Requirement: Account registration
The system SHALL allow anyone with network access to register using a unique username, email address, and password. Email addresses SHALL be treated as unverified, and registration SHALL NOT require email delivery.

#### Scenario: Register an account
- **WHEN** a person submits an available username, a valid email address, and an acceptable password
- **THEN** the system creates the account and signs the person in

### Requirement: Username and password sign-in
The system SHALL authenticate users with a case-insensitive username and password and SHALL issue a secure, HTTP-only session cookie.

#### Scenario: Sign in
- **WHEN** a registered user supplies their username and password
- **THEN** the system establishes an authenticated session

### Requirement: Configurable password policy
The system SHALL enforce a configurable minimum password length, defaulting to eight characters, on registration and password changes. It SHALL allow passwords of at least 64 characters, including whitespace and Unicode, without silent truncation.

#### Scenario: Register with the configured minimum
- **WHEN** a person chooses a password meeting the configured minimum length
- **THEN** the system accepts it if it satisfies the remaining registration requirements

### Requirement: Login throttling
The system SHALL limit sign-in requests to ten per client IP address within fifteen minutes and retain the counters across application restarts.

#### Scenario: Login limit reached
- **WHEN** a client exceeds the sign-in limit
- **THEN** the system rejects the request temporarily and indicates when to retry

### Requirement: Session logout
The system SHALL end the current session when a user signs out.

#### Scenario: Sign out
- **WHEN** a signed-in user signs out
- **THEN** the session no longer grants access to protected resources

### Requirement: Authentication edge cases
The system SHALL reject invalid credentials and passwords below the configured minimum without exposing sensitive information. Increasing the minimum SHALL NOT invalidate existing passwords or sessions.

#### Scenario: Incorrect credentials
- **WHEN** a person submits an incorrect username or password
- **THEN** the system denies sign-in with a generic error

#### Scenario: Password is too short
- **WHEN** a person chooses a password shorter than the configured minimum
- **THEN** the system rejects it and reports the minimum length

#### Scenario: Minimum is increased
- **WHEN** the administrator increases the minimum password length
- **THEN** existing users can still sign in with their previously accepted passwords
