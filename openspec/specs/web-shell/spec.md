# web-shell Specification

## Purpose
The browser application frame: routes, the top bar with navigation and due count, the home dashboard, the shared
UI behaviours every screen relies on (dialogs, toasts, tabs, switches, steppers, progress and result bars), how the
client talks to the API, and how the built app is served and packaged as a container image.

## Requirements

### Requirement: Route table
The system SHALL serve these client routes inside the app shell: `/` home, `/onboarding`, `/repertoires/:id`
repertoire overview, `/repertoires/:id/build` builder (optional `?line=` of comma-separated UCI moves),
`/repertoires/:id/browse`, `/repertoires/:id/settings` (repertoire screen), `/repertoires/:id/import`, `/practice`
(optional `repertoireId`, `mode`, `all` query parameters), `/games`, `/settings` and `/dev/board` (board and UI kit
demo). Any other URL SHALL show a "Page not found" screen inside the app shell, and an error thrown while rendering a
screen SHALL show a "Something went wrong" screen with the error message inside the app shell; both offer a "Back to
home" action.

#### Scenario: Builder URL with a line
- **WHEN** the app links to the builder of repertoire `r1` at the line e2e4 e7e5
- **THEN** the URL is `/repertoires/r1/build?line=e2e4,e7e5`

#### Scenario: Builder URL without a line
- **WHEN** the line is empty
- **THEN** the URL is `/repertoires/r1/build` with no query

#### Scenario: Practice URL with options
- **WHEN** the app links to practice for repertoire `r1` including non-due moves
- **THEN** the URL is `/practice?repertoireId=r1&all=true`, omitting unset options

#### Scenario: Unknown URL
- **WHEN** the user opens `/foo`
- **THEN** the top bar is shown with a "Page not found" screen and a "Back to home" button

#### Scenario: Screen render error
- **WHEN** a screen throws while rendering
- **THEN** the top bar is shown with "Something went wrong", the error message and a "Back to home" button

### Requirement: Top bar
The system SHALL show on every screen a top bar with the "chessbook local" logo linking home, a breadcrumb area
that screens fill, and main navigation links Practice, Games and Settings, the current one highlighted.

#### Scenario: Navigate to settings
- **WHEN** the user clicks "Settings" in the top bar
- **THEN** `/settings` opens and the Settings link is marked active

#### Scenario: Narrow window
- **WHEN** the window is narrower than 640 px
- **THEN** the wordmark and breadcrumb are hidden

### Requirement: Breadcrumbs
The system SHALL let each screen render a breadcrumb into the top bar as items separated by chevrons; items with a
target are links and the last plain item is marked as the current page.

#### Scenario: Settings breadcrumb
- **WHEN** the Settings screen is open
- **THEN** the top bar shows the single crumb "Settings" as the current page

### Requirement: Due count badge
The system SHALL show next to "Practice" the number of moves due for practice when it is above 0, displayed as
"99+" above 99, refreshing it every 60 seconds; when the overview cannot be loaded no badge is shown.

#### Scenario: Many due
- **WHEN** 150 moves are due
- **THEN** the Practice link shows "99+"

#### Scenario: Nothing due
- **WHEN** 0 moves are due
- **THEN** no badge is shown

### Requirement: Sound preference applied globally
The system SHALL mute or unmute every app sound according to the `sound` setting as soon as it is known or changes.

#### Scenario: Sounds off
- **WHEN** `sound` is false
- **THEN** no move, capture, check, correct, wrong or session-complete sound is played anywhere

### Requirement: Home practice hero
The system SHALL head the home screen with a daily practice section: "N moves to practice" with a "Practice N due
moves" link when moves are due; otherwise "Build your first lines" when no move is saved in any repertoire, or "All
caught up" with the next due time ("Next review due in 3 hours.", or "Nothing is due right now.") and a "Practice
anyway" link to `/practice?all=true`.

#### Scenario: Moves due
- **WHEN** 12 moves are due
- **THEN** the hero reads "12 moves to practice" and links to `/practice`

#### Scenario: Caught up
- **WHEN** nothing is due, moves are saved and the next review is in 2 days
- **THEN** the hero reads "All caught up" and "Next review due in 2 days."

### Requirement: Daily goal ring and streak
The system SHALL show moves practised today out of the daily goal as a ring (fill capped at full, "Goal reached"
once done ≥ goal) and the current day streak, using goal 10 and 0 while the overview is unavailable.

#### Scenario: Goal reached
- **WHEN** 12 moves were practised today with a goal of 10
- **THEN** the ring is full, shows "12 of 10" and the caption "Goal reached"

### Requirement: Home repertoire cards
The system SHALL list every repertoire as a card linking to its overview with its side icon, name, saved move count
(or "Not started"), a due badge when moves are due, a "Complete" bar (0% when not started, "Calculating…" while
coverage is unknown) and a "Mastered" bar; skeleton cards show while loading.

#### Scenario: Started repertoire
- **WHEN** a repertoire has 34 saved moves, 3 due and coverage 0.42
- **THEN** its card shows "34 moves saved", a "3 due" badge and "Complete 42%"

### Requirement: Add a repertoire from home
The system SHALL offer an "Add a repertoire" card that opens a dialog asking a name (1–80 characters after
trimming) and a side (White/Black, default White); "Create and start building" (or Enter) creates it, closes the
dialog and opens its builder; a failure shows an error toast.

#### Scenario: Create
- **WHEN** the user enters "Sicilian Najdorf", picks Black and confirms
- **THEN** the repertoire is created and the builder for it opens

#### Scenario: Blank name
- **WHEN** the name is empty or only spaces
- **THEN** the create button is disabled

### Requirement: Home game review card
The system SHALL show a "Correct your opening mistakes" card linking to `/games`, describing the synced games where
the user left the repertoire: a prompt to sync when unknown, "No mistakes found…" when none, or "N games where you
left your repertoire too early." with a count badge.

#### Scenario: Mistakes found
- **WHEN** 3 synced games have mistakes
- **THEN** the card says "3 games where you left your repertoire too early." with a "3" badge

### Requirement: API client error handling
The system SHALL treat every non-2xx API response as an error carrying the HTTP status and the server's `error`
message, or "Request failed (STATUS)" when there is none; responses read through a shared schema are validated
before use.

#### Scenario: Not found
- **WHEN** an API call returns 404 with `{"error": "Repertoire not found"}`
- **THEN** the caller receives an error with message "Repertoire not found" and status 404

### Requirement: Server error responses
The server SHALL answer uncaught errors under `/api` with status 500 (or the status of a deliberate HTTP error) and a
JSON body `{ "error": <message> }`.

#### Scenario: Unexpected failure
- **WHEN** a handler throws an unexpected error
- **THEN** the response is 500 with `{"error": "<message>"}`

### Requirement: Query caching defaults
The system SHALL cache server data for 30 seconds before considering it stale, retry a failed request once, and not
refetch when the window regains focus.

#### Scenario: Revisit a screen quickly
- **WHEN** the user returns to a screen within 30 seconds
- **THEN** cached data is shown without refetching

### Requirement: Dialogs
The system SHALL show dialogs as modal overlays (centered, or as a right-hand sheet) that take focus when opened,
return focus to the previously focused element when closed, and close on Escape, on a click outside the panel or
on the close button; Escape inside an open dialog does not reach other keyboard handlers.

#### Scenario: Escape closes
- **WHEN** a dialog is open and the user presses Escape
- **THEN** the dialog closes and board keyboard navigation does not react

### Requirement: Toasts
The system SHALL show short notices at the bottom centre with a neutral, success or danger tone, at most 3 at a
time (oldest dropped), each disappearing after 3.5 seconds by default, optionally with an action button that runs
and dismisses the toast.

#### Scenario: Undo action
- **WHEN** a toast with an "Undo" action is shown and the user clicks Undo
- **THEN** the action runs and the toast disappears

#### Scenario: Fourth toast
- **WHEN** a fourth toast is shown while three are visible
- **THEN** the oldest is removed

### Requirement: Tabs and segmented controls keyboard
The system SHALL let tabs and segmented option groups be changed by click and, when focused, by ← and → (wrapping
around), moving focus to the newly selected option without triggering board navigation.

#### Scenario: Arrow through options
- **WHEN** the last segment is selected and focused and the user presses →
- **THEN** the first segment becomes selected and focused

### Requirement: Shared value displays
The system SHALL show progress bars with values clamped to 0–100% (non-numbers as 0) and the rounded percentage by
default, and win/draw/loss bars with whole percentages summing to 100 (largest remainder), labelling only segments
of at least 12% and saying "No games" when there are none.

#### Scenario: WDL rounding
- **WHEN** results are 1 White win, 1 draw, 1 Black win
- **THEN** the bar shows 34%, 33%, 33%

#### Scenario: Narrow segment
- **WHEN** results are 60 / 5 / 35
- **THEN** the draw segment is drawn without a label

### Requirement: Number steppers
The system SHALL step numeric values by 1 between a minimum and maximum, disabling − at the minimum and + at the
maximum or when incrementing is not allowed.

#### Scenario: At minimum
- **WHEN** the value equals the minimum
- **THEN** the − button is disabled

### Requirement: Reduced motion
The system SHALL disable CSS transitions and animations when the operating system requests reduced motion.

#### Scenario: Reduced motion on
- **WHEN** the browser reports `prefers-reduced-motion: reduce`
- **THEN** UI transitions run instantly

### Requirement: Single-process serving of the built app
The system SHALL, when the web app has been built, serve it from the API server on the same port: existing static
files are served as-is and any other GET path falls back to the app's `index.html`, so client routes can be
reloaded. The server listens on `HOST` (default 127.0.0.1) and `PORT` (default 4317) and stores data in
`DATABASE_PATH` (default `data/chessbook.sqlite` at the repo root), creating its folder if needed.

#### Scenario: Reload a client route
- **WHEN** the browser reloads `/repertoires/r1/build` against the server
- **THEN** the app's `index.html` is returned and the route renders

### Requirement: Container image
The system SHALL build a container image that runs the server with the built web app on port 4317 bound to
0.0.0.0, keeps the SQLite database under the `/data` volume, uses the bundled Stockfish binary for server-side
evaluations, runs as root unless `PUID`/`PGID` are given (then it takes ownership of `/data` and drops to that
user), and forwards signals through an init process.

#### Scenario: Run with a host user
- **WHEN** the container starts with `PUID=1000 PGID=1000` and a root-owned `/data` mount
- **THEN** `/data` is chowned to 1000:1000 and the server runs as that user

### Requirement: Release pipeline
The system SHALL, on pushes to `main`, `vX.Y.Z` tags and manual runs, run the full check suite and then publish a
multi-architecture (amd64, arm64) image to the GitHub container registry tagged `edge` and `sha-<short>` for main
pushes, `latest`, `X.Y.Z` and `X.Y` for version tags, and `sha-<short>` only for manual runs.

#### Scenario: Version tag
- **WHEN** tag `v1.2.3` is pushed and checks pass
- **THEN** the image is published as `latest`, `1.2.3` and `1.2`

#### Scenario: Checks fail
- **WHEN** `pnpm check` fails
- **THEN** no image is built or published
