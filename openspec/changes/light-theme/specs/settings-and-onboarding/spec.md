## MODIFIED Requirements

### Requirement: Settings fields and defaults
The system SHALL keep exactly one settings record with these fields and defaults: `rating` 1500, `ratingSystem`
`lichess`, `timeControl` `blitz`, `coverageThreshold` 1/150, `practiceMode` `individual`, `dailyGoal` 10,
`pauseAfterMove` `never`, `sound` true, `animation` `normal`, `theme` `dark`, `onboarded` false, and no
`lichessUsername` or `chesscomUsername`.

#### Scenario: Fresh install
- **WHEN** no settings have ever been saved and a client calls `GET /api/settings`
- **THEN** the response is 200 with the default values above and without username fields

#### Scenario: Partially stored settings
- **WHEN** only some fields are stored
- **THEN** reading settings returns the stored values merged over the defaults

#### Scenario: Settings saved before the theme existed
- **WHEN** the stored settings have no `theme`
- **THEN** reading settings returns `theme` `dark` with the stored values

### Requirement: Enumerated settings values
The system MUST accept `ratingSystem` only as `lichess`, `chesscom`, `fide` or `uscf`; `timeControl` as `bullet`,
`blitz`, `rapid` or `classical`; `practiceMode` as `individual`, `lines-every-time` or `lines-once-per-session`;
`pauseAfterMove` as `never`, `mistakes` or `always`; `animation` as `none`, `fast`, `normal` or `slow`; `theme` as
`dark` or `light`; and `sound` and `onboarded` only as booleans.

#### Scenario: Unknown enum value
- **WHEN** a client patches `timeControl` to `correspondence`
- **THEN** the response is 400

#### Scenario: Switch to the light theme
- **WHEN** a client patches `{"theme": "light"}`
- **THEN** the response is 200 with `theme` `light` and later reads return it

#### Scenario: Unknown theme
- **WHEN** a client patches `theme` to `sepia`
- **THEN** the response is 400 and nothing is stored
