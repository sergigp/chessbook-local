# settings-and-onboarding Specification

## Purpose
A single set of user settings (rating, time control, coverage depth, practice behaviour, board preferences and
online usernames) persisted on the server, exposed over `/api/settings`, edited from the Settings screen, and
first filled in by a two-step onboarding flow that new users are sent to from the home screen.

## Requirements

### Requirement: Settings fields and defaults
The system SHALL keep exactly one settings record with these fields and defaults: `rating` 1500, `ratingSystem`
`lichess`, `timeControl` `blitz`, `coverageThreshold` 1/150, `practiceMode` `individual`, `dailyGoal` 10,
`pauseAfterMove` `never`, `sound` true, `animation` `normal`, `onboarded` false, and no `lichessUsername` or
`chesscomUsername`.

#### Scenario: Fresh install
- **WHEN** no settings have ever been saved and a client calls `GET /api/settings`
- **THEN** the response is 200 with the default values above and without username fields

#### Scenario: Partially stored settings
- **WHEN** only some fields are stored
- **THEN** reading settings returns the stored values merged over the defaults

### Requirement: Numeric settings ranges
The system MUST accept `rating` only as an integer 400–3200, `dailyGoal` only as an integer 1–500 and
`coverageThreshold` only as a number greater than 0 and at most 0.1.

#### Scenario: Out of range rating
- **WHEN** a client sends `PATCH /api/settings` with `{"rating": 9000}`
- **THEN** the response is 400 and nothing is stored

#### Scenario: Zero daily goal
- **WHEN** a client patches `dailyGoal` to 0
- **THEN** the response is 400

### Requirement: Enumerated settings values
The system MUST accept `ratingSystem` only as `lichess`, `chesscom`, `fide` or `uscf`; `timeControl` as `bullet`,
`blitz`, `rapid` or `classical`; `practiceMode` as `individual`, `lines-every-time` or `lines-once-per-session`;
`pauseAfterMove` as `never`, `mistakes` or `always`; `animation` as `none`, `fast`, `normal` or `slow`; and
`sound` and `onboarded` only as booleans.

#### Scenario: Unknown enum value
- **WHEN** a client patches `timeControl` to `correspondence`
- **THEN** the response is 400

### Requirement: Username format
The system MUST accept a Lichess or Chess.com username only if, after trimming surrounding whitespace, it is 2–40
characters of letters, digits, `_` or `-`; the trimmed value is what is stored.

#### Scenario: Username with spaces around it
- **WHEN** a client patches `lichessUsername` to `"  ab  "`
- **THEN** the stored and returned username is `ab`

#### Scenario: Invalid username
- **WHEN** a client patches `chesscomUsername` to `"a b"` or to a single character
- **THEN** the response is 400

### Requirement: Read settings endpoint
The system SHALL expose `GET /api/settings`, returning 200 with the full current settings object.

#### Scenario: Read after update
- **WHEN** settings were patched earlier
- **THEN** `GET /api/settings` returns the patched values

### Requirement: Partial update endpoint
The system SHALL expose `PATCH /api/settings` taking a JSON object with any subset of the settings fields; it
SHALL change only the fields present, persist the result and respond 200 with the full updated settings. Unknown
fields are ignored and an empty object leaves settings unchanged.

#### Scenario: Update some fields
- **WHEN** a client patches `{"rating": 1190, "ratingSystem": "chesscom", "chesscomUsername": "hero"}`
- **THEN** the response is 200 with the defaults except those three fields
- **AND** later reads return the same values

#### Scenario: Validation error body
- **WHEN** the patch body fails validation or is not valid JSON
- **THEN** the response is 400 with a JSON body `{ "success": false, "error": { "name": "ZodError", "message": … } }`

### Requirement: Clearing a username
The system SHALL clear a stored username when the patch sets it to `null`, and SHALL leave it unchanged when the
field is absent.

#### Scenario: Clear the Chess.com username
- **WHEN** `chesscomUsername` is `hero` and a client patches `{"chesscomUsername": null}`
- **THEN** the response no longer contains `chesscomUsername` and the stored settings equal the defaults

### Requirement: Usernames seeded from the environment
The system SHALL, at server start and only while `onboarded` is false, fill a missing Chess.com username from the
`CHESSCOM_USERNAME` environment variable and a missing Lichess username from `LICHESS_USERNAME`; usernames already
stored are kept.

#### Scenario: First start with environment usernames
- **WHEN** the server starts with `LICHESS_USERNAME=alice`, no stored Lichess username and `onboarded` false
- **THEN** settings report `lichessUsername` `alice`

#### Scenario: Cleared username after onboarding
- **WHEN** the user finished onboarding and later cleared the Lichess username
- **THEN** a restart does not bring the environment username back

### Requirement: Client settings cache with fallback
The web app SHALL load settings once into a shared cache, use the default settings while they are loading, and
apply settings patches optimistically: the cache changes at once, is replaced by the server's response on success
and is rolled back on error.

#### Scenario: Optimistic toggle
- **WHEN** the user switches sounds off
- **THEN** the switch shows off immediately, before the server answers

#### Scenario: Failed save
- **WHEN** a settings patch is rejected by the server
- **THEN** the previous values are restored and, on the Settings screen, an error toast shows the failure

### Requirement: Settings screen
The system SHALL provide a Settings screen at `/settings` (breadcrumb "Settings") with sections Your rating,
Coverage depth, Practice, Board, Online accounts and Reset all learning; every control saves its change
immediately without a Save button.

#### Scenario: Change daily goal
- **WHEN** the user presses + on the daily goal stepper showing 10
- **THEN** `dailyGoal` 11 is saved

#### Scenario: Stepper limits
- **WHEN** the daily goal is 1 or 500
- **THEN** the decrease or increase button respectively is disabled

### Requirement: Rating fields
The system SHALL let the user pick a rating with a slider from 400 to 3200 in steps of 25, a rating platform
(Chess.com, Lichess, FIDE, USCF) and a time control (Bullet, Blitz, Rapid, Classical); the slider value is shown
while dragging and committed only on pointer release, key release or blur, and only if it changed.

#### Scenario: Drag the slider
- **WHEN** the user drags the rating slider from 1500 to 1800 and releases it
- **THEN** a single update with `rating` 1800 is sent

#### Scenario: Pick a platform
- **WHEN** the user clicks "FIDE"
- **THEN** `ratingSystem` `fide` is saved

### Requirement: Detect rating from Chess.com
The system SHALL show a "Detect from Chess.com" action only when a Chess.com username is set; it fetches the
user's Chess.com ratings per time control, applies the first available of rapid, blitz, classical, bullet (rating
clamped to 400–3200 and rounded, platform set to Chess.com) and shows each detected time control as a chip that
applies that rating when clicked.

#### Scenario: Ratings found
- **WHEN** detection returns blitz 1210 and bullet 1105
- **THEN** rating 1210, platform Chess.com and time control blitz are applied
- **AND** chips "Blitz 1210" and "Bullet 1105" are shown, the applied one pressed

#### Scenario: No rated games
- **WHEN** detection returns no ratings
- **THEN** the message "No rated games found on Chess.com." is shown and nothing changes

#### Scenario: Detection fails
- **WHEN** the ratings request fails
- **THEN** the error message (or "Could not reach Chess.com.") is shown

### Requirement: Coverage depth presets
The system SHALL offer coverage depth as presets "Cover positions seen in 1 in N games": Standard 150, Advanced
200, Tournament ready 300, Bulletproof 400, Expert 600, Encyclopedic 1000; choosing one saves `coverageThreshold`
= 1/N. A stored threshold that matches no preset is shown as a selected, non-selectable "Custom" option.

#### Scenario: Pick a preset
- **WHEN** the user selects "Expert"
- **THEN** `coverageThreshold` 1/600 is saved

#### Scenario: Custom threshold
- **WHEN** the stored threshold is 1/250
- **THEN** a "Custom — 1 in 250 games" option is shown selected and clicking it does nothing

### Requirement: Practice, board and account settings controls
The system SHALL let the user choose the practice mode (Individual moves, Complete lines every time, Complete lines
once per session), the pause after a move (Never, After mistakes, Always), sounds on/off, piece animation (Off,
Fast, Normal, Slow) and the Chess.com and Lichess usernames.

#### Scenario: Turn animation off
- **WHEN** the user picks "Off" for piece animation
- **THEN** `animation` `none` is saved and boards stop animating moves

### Requirement: Username fields commit on Enter or blur
The system SHALL keep a draft for each username field, commit it on Enter or blur only when it differs from the
saved value and is valid, revert the draft on Escape, show the validation message under an invalid draft, and save
an empty or whitespace-only draft as clearing the username.

#### Scenario: Invalid draft
- **WHEN** the user types `a b` in the Lichess username field and presses Enter
- **THEN** "Invalid username" is shown and nothing is saved

#### Scenario: Clear the field
- **WHEN** the user empties the Chess.com username field and leaves it
- **THEN** the Chess.com username is cleared

### Requirement: Reset all learning
The system SHALL offer "Reset learning" behind a confirmation dialog ("Reset all learning?"); confirming calls the
practice reset endpoint, closes the dialog, refreshes all cached data and shows "Learning progress reset"; a failure
shows "Could not reset learning". Repertoires are kept.

#### Scenario: Confirm reset
- **WHEN** the user clicks "Reset learning" and confirms
- **THEN** practice progress is erased, every query is refetched and a success toast appears

#### Scenario: Cancel reset
- **WHEN** the user cancels the dialog
- **THEN** nothing is reset

### Requirement: Redirect to onboarding
The system SHALL redirect the home screen to `/onboarding` (replacing the history entry) once settings are loaded
and `onboarded` is false; other screens do not redirect.

#### Scenario: First visit
- **WHEN** a user with `onboarded` false opens `/`
- **THEN** they land on `/onboarding`

### Requirement: Onboarding step 1, rating
The system SHALL start onboarding with "What’s your rating?" (breadcrumb "Getting started › Step 1 of 2") showing
the rating fields prefilled from settings; "Continue" saves rating, platform and time control and moves to step 2
once the save succeeds; if the save fails the user stays on step 1 with the chosen values and sees an error message;
"Skip setup" marks the user onboarded and goes home.

#### Scenario: Continue
- **WHEN** the user sets 1200 Chess.com rapid and clicks Continue
- **THEN** those three values are saved and the guided builder step is shown

#### Scenario: Continue fails
- **WHEN** the user clicks Continue and saving the rating fails
- **THEN** step 1 stays shown with the values the user chose and an error toast with the failure message appears

#### Scenario: Skip setup
- **WHEN** the user clicks "Skip setup"
- **THEN** `onboarded` true is saved and the user is taken to `/` (replacing history), even if the save fails

### Requirement: Onboarding step 2, guided first moves
The system SHALL show step 2 as the builder for the user's White repertoire (without builder tools), titled
"Let’s add your first move" until a move is saved, with progress pips counting saved moves towards a target of 4.
"Skip" (or "Finish" after a move was saved) marks the user onboarded and goes home; "Practice what you’ve added",
enabled after the first saved move and highlighted once 4 are saved, marks the user onboarded and goes to
practice. When the builder cannot be shown, step 2 SHALL show a card explaining why with a "Finish setup" button
that marks the user onboarded and goes home.

#### Scenario: Progress text
- **WHEN** the user has saved 2 moves
- **THEN** the intro reads "2 moves added, 2 to go. Answer your opponent’s reply."

#### Scenario: Target reached
- **WHEN** 4 or more moves are saved
- **THEN** all pips are on, the text suggests practising, and the practice button is the primary action

#### Scenario: No White repertoire
- **WHEN** no White repertoire exists
- **THEN** step 2 reads "You have no White repertoire yet. Create one from home to start building." with a
  "Finish setup" button that marks the user onboarded and goes home

#### Scenario: Repertoires loading or failed
- **WHEN** repertoires are still loading, or could not be loaded
- **THEN** step 2 reads "Loading your repertoires…" or "Your repertoires could not be loaded." with the same
  "Finish setup" button
