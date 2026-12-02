# platform Specification

## Purpose
Cross-cutting behaviour of the local chessbook server: how it is configured and started, how the HTTP API is laid out and reports errors and validation failures, how data is persisted in SQLite and migrated, how identifiers and timestamps are produced, and how outgoing calls to Lichess are throttled and time-boxed.

## Requirements

### Requirement: Server configuration
The server SHALL listen on `PORT` (default `4317`) and `HOST` (default `127.0.0.1`), store its database at `DATABASE_PATH` (default `data/chessbook.sqlite` at the repository root), send `LICHESS_TOKEN` (optional) as bearer token to Lichess, and use a local UCI engine at `STOCKFISH_PATH` when that variable is set.

#### Scenario: Defaults
- **WHEN** the server starts without any of these variables
- **THEN** it listens on `http://127.0.0.1:4317` and logs `chessbook server on http://127.0.0.1:4317`

#### Scenario: Container image
- **WHEN** the server runs in the published container image
- **THEN** it listens on `0.0.0.0:4317`, keeps its database at `/data/chessbook.sqlite` and uses the bundled Stockfish

#### Scenario: Without token
- **WHEN** `LICHESS_TOKEN` is not set
- **THEN** Lichess requests are sent without an authorization header

### Requirement: Startup seeding
The server SHALL, on startup, create the default repertoires when none exist and, while onboarding is not finished, fill the Chess.com and Lichess usernames from `CHESSCOM_USERNAME` and `LICHESS_USERNAME` when the settings have none.

#### Scenario: Username from environment
- **WHEN** onboarding is not finished, no Lichess username is saved and `LICHESS_USERNAME=alice` is set
- **THEN** the saved Lichess username becomes `alice`

#### Scenario: After onboarding
- **WHEN** onboarding is finished and the user has cleared a username
- **THEN** the environment value is not brought back

### Requirement: Single-process web serving
The server SHALL, when the web app has been built, serve its static files from the same port as the API and answer any other GET outside `/api` with the web app's `index.html`; a request under `/api` that matches no route SHALL be answered with 404 and `{ "error": "Not found" }`, whether or not the web app is built. In development the web app runs on port 5173 and proxies `/api` to the server.

#### Scenario: Client-side route
- **WHEN** a built server receives `GET /repertoires/abc`
- **THEN** it answers with `index.html`

#### Scenario: Unknown API route
- **WHEN** the server receives `GET /api/does-not-exist`
- **THEN** it answers 404 with `{ "error": "Not found" }` and not `index.html`

### Requirement: API layout
The server SHALL expose its JSON API under `/api` with the route groups `/api/settings`, `/api/repertoires` (including import and export), `/api/positions`, `/api/practice` and `/api/games`.

#### Scenario: Prefix
- **WHEN** a client calls a settings route
- **THEN** it is reached under `/api/settings`

### Requirement: Error envelope
The server SHALL answer handled errors with a JSON body `{ "error": "<message>" }` and an HTTP status matching the failure (404 for a missing resource, 422 for content that cannot be processed, 400 for an invalid request), and SHALL answer any unexpected failure with 500 and `{ "error": "Internal server error" }` after logging the full error, without exposing the error's own message.

#### Scenario: Unexpected failure
- **WHEN** a handler throws an unexpected error
- **THEN** the response is 500 with `{ "error": "Internal server error" }` and the error is logged

#### Scenario: Internal details hidden
- **WHEN** a handler throws an unexpected error whose message is `UNIQUE constraint failed: repertoire_move.repertoire_id`
- **THEN** the response body does not contain that message

#### Scenario: Malformed JSON
- **WHEN** a request body declared as JSON cannot be parsed
- **THEN** the response is 400 with `{ "error": "Malformed JSON in request body" }`

### Requirement: Request validation
The server SHALL validate path parameters, query parameters and JSON bodies against schemas before running a route, and SHALL answer an invalid request with 400 and the body `{ "success": false, "error": { "name": "ZodError", "message": "<JSON list of issues>" } }` without touching stored data.

#### Scenario: Invalid body
- **WHEN** a JSON body misses a required field
- **THEN** the response is 400 with `success: false` and the issue list serialised in `error.message`

#### Scenario: Repertoire id
- **WHEN** a repertoire id path parameter is empty or longer than 64 characters
- **THEN** the request is rejected with 400

### Requirement: SQLite persistence
The server SHALL persist all data in a single SQLite file, creating its directory when missing, using write-ahead logging, enforcing foreign keys and waiting up to 5 seconds on a locked database; tests use a fresh in-memory database.

#### Scenario: First start
- **WHEN** the server starts with a database path whose directory does not exist
- **THEN** the directory and the database are created

### Requirement: Migrations on startup
The server SHALL bring the database schema to the latest version on every start by applying, in order, every migration not yet applied, and SHALL refuse to start when a migration fails; shipped migrations are never edited, changes are added as new migrations.

#### Scenario: Fresh database
- **WHEN** the server opens an empty database
- **THEN** all tables exist afterwards (settings, repertoires, repertoire moves, notes, SRS cards, review logs, practice sessions, explorer cache, evaluation cache, coverage cache, games, daily activity)

#### Scenario: Failed migration
- **WHEN** a migration throws
- **THEN** startup fails with that error

### Requirement: Stored data integrity
The server SHALL allow at most one move per repertoire, position and UCI move and at most one note per repertoire, position and move, SHALL delete a repertoire's moves, notes and coverage cache with it, SHALL delete a move's SRS card and review logs with the move, and SHALL detach games from a deleted repertoire instead of deleting them.

#### Scenario: Repertoire deleted
- **WHEN** a repertoire is deleted
- **THEN** its moves, notes, cards, review logs and coverage cache are gone and its games remain with no repertoire

### Requirement: Storage conventions
The server SHALL store booleans as 0/1, timestamps as ISO-8601 UTC strings taken from the clock, and generate new identifiers as random UUIDs.

#### Scenario: New move
- **WHEN** a move is created
- **THEN** it gets a UUID id and an ISO-8601 creation timestamp

### Requirement: Note storage
The server SHALL upsert a note by repertoire, position and move, and SHALL delete it when saved with a blank text.

#### Scenario: Blank note
- **WHEN** a note is saved with only whitespace
- **THEN** the stored note for that move is deleted

### Requirement: Lichess request throttling
The server SHALL send Lichess opening explorer requests and cloud evaluation requests each through its own queue that runs one request at a time with at least 300 ms between request starts, in arrival order.

#### Scenario: Burst of lookups
- **WHEN** three explorer lookups are requested at once
- **THEN** they are sent one after another, each at least 300 ms after the previous one started

#### Scenario: Failed request
- **WHEN** a queued request fails
- **THEN** the error reaches its caller and the queue carries on with the next request

### Requirement: Back-off on HTTP 429
The server SHALL, when Lichess answers a throttled request with HTTP 429, pause that queue for 60 seconds for every caller and retry the request, up to 3 retries, returning the last response after that; each attempt times out after 20 seconds.

#### Scenario: Rate limited
- **WHEN** Lichess answers 429 once and then 200
- **THEN** the queue waits 60 seconds, the request is retried and the caller receives the 200 response

#### Scenario: Persistent 429
- **WHEN** Lichess answers 429 four times in a row
- **THEN** the caller receives the fourth 429 response

### Requirement: Network time budget
The server SHALL wait at most 2.5 seconds for Lichess data while answering a request, answer with what it already has when the budget runs out, and let the slow request finish in the background.

#### Scenario: Slow Lichess
- **WHEN** a Lichess lookup takes longer than 2.5 seconds
- **THEN** the response is sent without it and the lookup keeps running
