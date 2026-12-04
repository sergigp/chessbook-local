# Spec Delta

## MODIFIED Requirements

### Requirement: Top bar
The system SHALL show on every screen a top bar with the "chessbook local" logo linking home, a breadcrumb area
that screens fill, and main navigation links Practice, My games and Settings, the current one highlighted.

#### Scenario: Navigate to settings
- **WHEN** the user clicks "Settings" in the top bar
- **THEN** `/settings` opens and the Settings link is marked active

#### Scenario: Navigate to my games
- **WHEN** the user clicks "My games" in the top bar
- **THEN** `/games` opens, the My games link is marked active and the breadcrumb reads "Home › My games"

#### Scenario: Narrow window
- **WHEN** the window is narrower than 640 px
- **THEN** the wordmark and breadcrumb are hidden
