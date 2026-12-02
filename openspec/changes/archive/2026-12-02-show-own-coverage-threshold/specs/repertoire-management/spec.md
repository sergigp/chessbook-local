## MODIFIED Requirements

### Requirement: Repertoire overview endpoint
The system SHALL expose `GET /api/repertoires/:id/overview` returning `id`, `name`, `side`, effective `threshold`, `ownThreshold` (only when the repertoire has its own coverage threshold), `coverage` (omitted when incomplete), `mastery`, `savedCount`, `autofilledCount`, `dueCount`, `nextDueAt` (optional), `biggestGap` (optional), `stats` (optional) and `updating`.

#### Scenario: Overview of a line
- **WHEN** the overview of a white repertoire holding 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.d3 is requested with explorer data cached
- **THEN** `savedCount` is 4, `autofilledCount` 0, `dueCount` 4, `threshold` is 1/150, `ownThreshold` is absent and `biggestGap` is the position after 1.e4 c5 with its SAN line and opening name

#### Scenario: Own threshold equal to the global one
- **WHEN** the repertoire's own coverage threshold is 1/150 and the global setting is 1/150
- **THEN** both `threshold` and `ownThreshold` are 1/150

#### Scenario: Unknown repertoire
- **WHEN** the id does not exist
- **THEN** the response is 404

### Requirement: Repertoire settings screen
The web app SHALL provide at `/repertoires/:id/settings` a name field that saves on Enter or blur (blank names rejected), a coverage depth picker (global setting, presets 1 in 150/200/300/400/600/1000, or a read-only custom value), import/export links, and a danger zone with remove-autofilled, trim and delete actions, each confirmed in a dialog. The picker shows "Use my global setting" selected only when the repertoire has no own threshold; otherwise the preset or custom value of its own threshold is selected, even when it equals the global setting.

#### Scenario: Reset to global depth
- **WHEN** the user selects "Use my global setting"
- **THEN** the repertoire's threshold is reset with `coverageThreshold: null`

#### Scenario: Own threshold equal to the global one
- **WHEN** the repertoire has its own threshold 1/150 and the global setting is 1/150
- **THEN** the "Standard" (1 in 150) preset is selected, not "Use my global setting"

#### Scenario: Delete confirmed
- **WHEN** the user confirms "Delete repertoire"
- **THEN** the repertoire is deleted, a "Deleted <name>" toast is shown and the app navigates home
