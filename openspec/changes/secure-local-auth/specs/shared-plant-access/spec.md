# Shared Plant Access

## Purpose

Make the plant collection available to signed-in users while preserving creator-only control over plant deletion.

## ADDED Requirements

### Requirement: Shared plant visibility
The system SHALL allow every signed-in user to view all plants and their associated plant information.

#### Scenario: View another user's plant
- **GIVEN** one user has created a plant
- **WHEN** another signed-in user opens the plant collection
- **THEN** the plant and its details are available to that user

### Requirement: Shared plant updates
The system SHALL allow every signed-in user to update any plant and its related information, including care schedules, care actions, propagation records, and photos.

#### Scenario: Update another user's plant
- **GIVEN** one user has created a plant
- **WHEN** another signed-in user updates the plant or records a care action
- **THEN** the update is saved and visible to signed-in users

### Requirement: Creator attribution
The system SHALL retain the original creator's identity when another user updates a plant.

#### Scenario: Creator remains unchanged
- **WHEN** a signed-in user edits a plant created by another user
- **THEN** the original creator remains the plant's creator

### Requirement: Creator-only plant deletion
The system SHALL allow only the original creator to delete a plant.

#### Scenario: Creator deletes a plant
- **WHEN** the creator deletes their plant
- **THEN** the system removes the plant and its dependent records

### Requirement: Plant access edge cases
The system SHALL reject unauthenticated access to plant data and mutations and SHALL reject plant deletion by anyone other than its creator.

#### Scenario: Non-creator attempts deletion
- **WHEN** a signed-in user attempts to delete a plant created by another user
- **THEN** the system denies deletion and leaves the plant intact

#### Scenario: Unauthenticated care action
- **WHEN** a person without a valid session attempts to record a care action
- **THEN** the system rejects the request without changing plant data
