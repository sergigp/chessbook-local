## MODIFIED Requirements

### Requirement: Incremental sync
The system SHALL ask each source only for games played after the most recently played stored game of that source
played by the source's configured username (compared case-insensitively), and only keep games whose played time is
strictly later than it.

#### Scenario: Older game already stored
- **WHEN** a game played on 2026-11-01 is stored and the source offers it plus one played on 2026-11-20
- **THEN** only the 2026-11-20 game is fetched and added (`fetched: 1, added: 1`)

#### Scenario: First sync
- **WHEN** no game of a source is stored
- **THEN** the source is asked for its most recent games without a lower date bound

#### Scenario: Username changed
- **WHEN** games of the Chess.com username `old` are stored, the username is changed to `new` and no game of `new` is
  stored
- **THEN** Chess.com is asked for the most recent games of `new` without a lower date bound
