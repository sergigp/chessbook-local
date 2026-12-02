## ADDED Requirements

### Requirement: Only games of the configured usernames count
The system SHALL review, list as mistakes or gaps, report performance for and build repertoires from only the stored
games played by the currently configured username of their source (compared case-insensitively). Stored games of
other usernames, or of a source with no configured username, are kept but ignored.

#### Scenario: Username changed
- **WHEN** a mistake game of the Chess.com username `old` is stored and the Chess.com username is changed to `new`
- **THEN** the review list, the performance report and import from games no longer use that game

#### Scenario: Username restored
- **WHEN** the Chess.com username is changed back to `old`
- **THEN** that game counts again
