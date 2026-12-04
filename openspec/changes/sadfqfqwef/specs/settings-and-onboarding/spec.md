## ADDED Requirements

### Requirement: Winning threshold setting
The system SHALL keep a `winningThreshold` setting, in pawns from the repertoire side's point of view, accepting only
1, 1.5, 2, 2.5 or 3, with default 1.5. A settings record stored without it reads as 1.5. It is read and changed with
the other settings through `GET /api/settings` and `PATCH /api/settings`.

#### Scenario: Default
- **WHEN** no winning threshold has ever been saved and a client calls `GET /api/settings`
- **THEN** the response has `winningThreshold: 1.5`

#### Scenario: Change it
- **WHEN** a client sends `PATCH /api/settings` with `{"winningThreshold": 2.5}`
- **THEN** the response is 200 with `winningThreshold: 2.5` and later reads return 2.5

#### Scenario: Value outside the choices
- **WHEN** a client patches `winningThreshold` to 1.2 or to 3.5
- **THEN** the response is 400 and nothing is stored

### Requirement: Winning lines setting control
The Settings screen SHALL show a "Winning lines" card explaining "End a line once the engine gives you at least this
advantage." with a segmented control labelled "Winning threshold" offering +1.0, +1.5, +2.0, +2.5 and +3.0, the saved
value selected; choosing one saves it at once, and a failed save rolls back and shows the error like the other
settings.

#### Scenario: Choose a threshold
- **WHEN** I choose +2.0 on the Settings screen
- **THEN** `PATCH /api/settings` is sent with `{"winningThreshold": 2}` and +2.0 stays selected after a reload
