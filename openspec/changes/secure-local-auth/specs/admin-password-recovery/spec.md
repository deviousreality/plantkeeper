# Administrator Password Recovery

## Purpose

Let trusted administrators restore account access without an email delivery service while preventing continued use of old sessions.

## ADDED Requirements

### Requirement: Protected administrator reset
The system SHALL provide a password-reset screen accessible only to explicitly designated administrators. An administrator SHALL be able to reset a user's password after verifying the user's identity through an appropriate offline process.

#### Scenario: Reset through the administrator screen
- **GIVEN** a signed-in administrator has verified a user's identity
- **WHEN** the administrator resets that user's password
- **THEN** the user receives a temporary password through a separate trusted channel

### Requirement: Console recovery
The system SHALL provide a server-console password-reset command for operators, including recovery when an administrator cannot sign in.

#### Scenario: Reset through the server console
- **WHEN** an authorized server operator resets an account from the console
- **THEN** that account can use the new temporary password to recover access

### Requirement: Reset invalidates sessions
A successful administrative reset SHALL invalidate all existing sessions for the affected account.

#### Scenario: Old session after reset
- **GIVEN** a user has an active session
- **WHEN** an administrator resets that user's password
- **THEN** the old session cannot access protected resources

### Requirement: Change temporary password
After a reset, the system SHALL require the affected user to choose a new password before accessing normal application features.

#### Scenario: First sign-in after reset
- **WHEN** the user signs in with the temporary password
- **THEN** the system directs the user to change it before allowing other protected actions

### Requirement: Recovery edge cases
The system SHALL reject unauthorized reset attempts and SHALL NOT expose temporary passwords in logs or command-line arguments.

#### Scenario: Non-administrator requests a reset
- **WHEN** a signed-in non-administrator attempts to reset another user's password
- **THEN** the system denies the request and leaves the account unchanged

#### Scenario: Reset cannot invalidate old sessions
- **WHEN** session revocation fails during a reset
- **THEN** the system reports failure and does not leave the old sessions usable with a completed reset
