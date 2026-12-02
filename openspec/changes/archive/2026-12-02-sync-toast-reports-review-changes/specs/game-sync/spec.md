# Spec Delta

## MODIFIED Requirements

### Requirement: Sync from the games screen
The system SHALL offer a "Sync games" action on the games screen when at least one username is configured, show it
as busy while syncing, and afterwards refresh the review, performance and practice overview data and show a toast
summarising the report: "<n> new game(s): <m> mistake(s), <g> gap(s)", or when no game was added "No new games"
followed by ": <m> mistake(s), <g> gap(s)" when the re-review found any, followed by any source errors, as an error
toast when there are errors.

#### Scenario: Sync with new games
- **WHEN** a sync adds 2 games with 1 mistake and 0 gaps
- **THEN** the toast reads "2 new games: 1 mistake, 0 gaps"

#### Scenario: No new games after a repertoire edit
- **WHEN** a sync adds no game but the re-review finds 2 mistakes and 1 gap
- **THEN** the toast reads "No new games: 2 mistakes, 1 gap"

#### Scenario: Nothing new
- **WHEN** a sync adds no game and finds no mistake or gap
- **THEN** the toast reads "No new games"

#### Scenario: No username
- **WHEN** the sync answers `422`
- **THEN** a toast asks to add a Lichess or Chess.com username with an "Open settings" action

#### Scenario: No account connected
- **WHEN** no username is configured
- **THEN** the games screen shows "Connect your accounts" with a link to settings instead of the review tabs
