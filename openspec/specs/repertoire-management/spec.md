# repertoire-management Specification

## Purpose
Repertoires are named, single-colour collections of opening moves. This capability covers creating, listing, renaming, re-thresholding and deleting repertoires, the default repertoires seeded on startup, and the read-only views that summarise a repertoire: coverage, gaps, mastery, due counts and quality stats, both over the HTTP API and in the web repertoire screens.

## Requirements

### Requirement: Repertoire shape
The system SHALL represent a repertoire with an id (1-64 chars), a name (trimmed, 1-80 chars), a side (`white` or `black`), an optional own coverage threshold (greater than 0 and at most 0.1) and an ISO creation timestamp.

#### Scenario: Name is trimmed
- **WHEN** a repertoire is created with name `"  Gambits  "`
- **THEN** it is stored and returned with name `"Gambits"`

#### Scenario: Threshold absent means global
- **WHEN** a repertoire has no own coverage threshold
- **THEN** the global `coverageThreshold` setting is used for all its analyses

### Requirement: Default repertoires on startup
The system SHALL, when the server starts and no repertoire exists at all, create "White openings" (white) and "Black openings" (black), in that order.

#### Scenario: Empty database
- **WHEN** the server starts with no repertoires
- **THEN** "White openings" and "Black openings" exist afterwards

#### Scenario: Existing repertoires
- **WHEN** the server starts and at least one repertoire exists
- **THEN** no repertoire is created

#### Scenario: All repertoires deleted
- **WHEN** the user deleted every repertoire and the server restarts
- **THEN** the two default repertoires are created again

### Requirement: Create repertoire endpoint
The system SHALL expose `POST /api/repertoires` with body `{ name, side }`, generating a new id and the current time as `createdAt`, and answering 201 with the created repertoire.

#### Scenario: Create
- **WHEN** `POST /api/repertoires` with `{ "name": "Gambits", "side": "white" }`
- **THEN** the response is 201 with `{ id, name: "Gambits", side: "white", createdAt }`
- **AND** the repertoire appears in the list

#### Scenario: Invalid side
- **WHEN** the body has `side: "green"`, an empty/blank name, or a name longer than 80 characters
- **THEN** the response is 400 and nothing is created

### Requirement: List repertoire summaries endpoint
The system SHALL expose `GET /api/repertoires` returning every repertoire ordered by creation time (then id), each with `id`, `name`, `side`, `coverage` (0..1, omitted when the analysis is incomplete), `mastery` (0..1), `savedCount` and `dueCount`.

#### Scenario: Summaries
- **WHEN** a white repertoire with a 4-own-move line and an empty black repertoire exist and explorer data is cached
- **THEN** the white summary has `savedCount: 4`, `dueCount: 4`, `mastery: 0` and a coverage value
- **AND** the empty black summary has `savedCount: 0` and a small non-zero coverage (replies to rare first moves count as covered)

#### Scenario: Coverage unknown
- **WHEN** explorer data needed for a repertoire's analysis is not cached
- **THEN** that summary omits `coverage` and the missing positions are fetched in the background

### Requirement: Update repertoire endpoint
The system SHALL expose `PATCH /api/repertoires/:id` with optional `name` and optional `coverageThreshold` (number in (0, 0.1] or `null`), applying only the fields present, where `null` removes the repertoire's own threshold so the global setting applies; it SHALL answer 200 with the updated repertoire.

#### Scenario: Rename and set threshold
- **WHEN** `PATCH /api/repertoires/white-1` with `{ "name": "Main", "coverageThreshold": 0.005 }`
- **THEN** the response is 200 with the new name and threshold, and both are persisted

#### Scenario: Reset threshold
- **WHEN** the body is `{ "coverageThreshold": null }` on a repertoire with an own threshold
- **THEN** the returned and stored repertoire has no `coverageThreshold`

#### Scenario: Unknown repertoire
- **WHEN** the id does not exist
- **THEN** the response is 404 with `{ "error": "Repertoire <id> not found" }`

#### Scenario: Invalid threshold
- **WHEN** `coverageThreshold` is 0, negative or above 0.1
- **THEN** the response is 400

### Requirement: Delete repertoire endpoint
The system SHALL expose `DELETE /api/repertoires/:id`, answering 204 and removing the repertoire together with its moves, notes, practice cards and review history, and cached coverage; games linked to it are kept but unlinked.

#### Scenario: Delete
- **WHEN** `DELETE /api/repertoires/white-1` on an existing repertoire
- **THEN** the response is 204 and only the other repertoires remain

#### Scenario: Unknown repertoire
- **WHEN** the id does not exist
- **THEN** the response is 404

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

### Requirement: Updating flag
The system SHALL report `updating: true` in the overview while the coverage analysis is incomplete, or while any explorer or engine-evaluation fetch is still pending in the background.

#### Scenario: Data missing from cache
- **WHEN** the overview is requested and explorer data for reached positions is not cached
- **THEN** `updating` is true, `coverage` and `stats` are omitted, and the missing band-explorer and masters positions are queued for background fetching

### Requirement: Incidence walk
The system SHALL walk the repertoire from the start position against band explorer data for the user's rating band: at an own-turn position the incidence is split evenly across the enabled own moves (disabled own moves count as absent); at an opponent-turn position each explorer reply m reaches its child with incidence × P(m), P(m) being its share of games. A position is needed when the incidence of the path reaching it is at least the threshold. Walking stops after 120 plies.

#### Scenario: Stored replies outside explorer
- **WHEN** a stored opponent reply is not listed by the explorer
- **THEN** it is still walked with incidence 0 and does not change coverage

### Requirement: Coverage formula
The system SHALL compute coverage (clamped to 0..1) as: own position = mean coverage of its enabled own moves' children; needed own position without an enabled own move = 0; opponent position = Σ P(m)·(needed(child) ? cov(child) : 1) plus the share of games not listed. Coverage is undefined when any reached opponent position lacks explorer data.

#### Scenario: Answering a gap never lowers coverage
- **WHEN** a move is added at a gap
- **THEN** the repertoire's coverage does not decrease

#### Scenario: Incomplete analysis
- **WHEN** an opponent-turn position reached has no explorer data available
- **THEN** coverage is undefined

### Requirement: Coverage memoisation
The system SHALL cache a complete analysis per repertoire keyed by a version derived from the stored moves (position, move, own/opponent flag, disabled flag), the effective threshold and the rating band, and reuse it while that version is unchanged, without consulting the explorer.

#### Scenario: Reuse
- **WHEN** summaries are computed once with explorer data and then again with an empty explorer cache and no change to the repertoire
- **THEN** the second call returns the same coverage

#### Scenario: Invalidation
- **WHEN** a move is added, removed, enabled/disabled, or the threshold or rating band changes
- **THEN** the analysis is recomputed

### Requirement: Gaps endpoint
The system SHALL expose `GET /api/repertoires/:id/gaps?limit=N` (N integer 1-500, default 20) returning the biggest gaps first: needed own-turn positions with no enabled own move, each with `epd`, `line` (highest-incidence path, UCI), `sanLine`, `incidence` (summed over paths, capped at 1) and optional `openingName`. Ties are ordered by shorter line.

#### Scenario: Two biggest gaps
- **WHEN** `GET /api/repertoires/white-1/gaps?limit=2` on the 1.e4 e5 line
- **THEN** the gaps after 1.e4 c5 (with "Sicilian Defense") and 1.e4 e6 are returned in that order

#### Scenario: Invalid limit
- **WHEN** `limit` is 0 or above 500
- **THEN** the response is 400

#### Scenario: Unknown repertoire
- **WHEN** the id does not exist
- **THEN** the response is 404

### Requirement: Mastery and due counts
The system SHALL compute, over enabled own moves: `savedCount` = their number; `dueCount` = those with no practice card or a card due now or earlier; `nextDueAt` = earliest future due date; `mastery` = Σ incidence × card mastery / Σ incidence (an unweighted mean when no incidence is known, 0 when there are no moves), where a move without a reviewed card has mastery 0. `autofilledCount` counts every stored move with source `autofill`.

#### Scenario: Weighted mastery
- **WHEN** two of four own moves have reviewed cards, one due in the future and one overdue
- **THEN** mastery is the incidence-weighted mean of their recall, `dueCount` is 3 and `nextDueAt` is the future date

### Requirement: Repertoire stats
The system SHALL compute stats from cached data only over reachable enabled own moves with band explorer data, each 0-100 and incidence-weighted: effectiveness = peer score, soundness = 1 − eval loss/300 cp (floored at 0), learnability = mean of band popularity and masters share; `total` is their sum (out of 300). A component with no data is 0; stats are omitted when no move has explorer data. Missing masters data and evaluations are queued for background fetching.

#### Scenario: Partial data
- **WHEN** band data is cached but no evaluations are known
- **THEN** soundness is 0, the other stats are computed, and the evaluations are prefetched

### Requirement: Repertoire tree endpoint
The system SHALL expose `GET /api/repertoires/:id/tree` returning the stored moves as a tree from the start position, each node with `uci`, `san`, `epdAfter`, `mine`, `disabled`, `incidence` (optional), `mastery` (own moves only), `due` (enabled own moves), `gap` (position after it is a gap) and `children`, children sorted by incidence descending (unknown last). A position reached again by transposition is expanded only at its first occurrence.

#### Scenario: Transposition
- **WHEN** the repertoire holds 1.Nf3 Nf6 2.c4 e6 and 1.c4 Nf6 2.Nf3
- **THEN** both roots have incidence 0.5 and the later occurrence of the shared position has no children

#### Scenario: Unknown repertoire
- **WHEN** the id does not exist
- **THEN** the response is 404

### Requirement: Repertoire list in the web app
The web app SHALL list repertoires White first then Black (each group in server order), showing saved-move count or "Not started", due badge, completion and mastery bars, and SHALL poll the list every 4 s while any repertoire's coverage is unknown, for at most 2 minutes without a change in the list.

#### Scenario: Not started
- **WHEN** a repertoire has no saved moves
- **THEN** its card shows "Not started" and 0% complete

#### Scenario: Coverage never arrives
- **WHEN** a repertoire's coverage stays unknown and the list does not change for 2 minutes
- **THEN** the list stops polling

#### Scenario: List changes after polling stopped
- **WHEN** polling stopped and a later fetch returns a different list with coverage still unknown
- **THEN** polling every 4 s resumes for up to another 2 minutes without change

### Requirement: Add repertoire dialog
The web app SHALL let the user add a repertoire with a name (1-80 characters after trimming) and a side, and after creation navigate to its builder.

#### Scenario: Create and build
- **WHEN** the user enters "Sicilian Najdorf", picks Black and confirms
- **THEN** the repertoire is created and the builder for it opens at the start position

### Requirement: Repertoire overview screen
The web app SHALL show at `/repertoires/:id` the coverage percentage with its threshold ("1 in N games") and biggest gap, the mastery percentage, the stats (or "Calculating…"), and up to 8 biggest gaps linking to the builder at each gap; it SHALL poll the overview and gaps every 2 s while `updating`.

#### Scenario: Build entry point
- **WHEN** the user clicks "Start building" / "Continue building (N saved)"
- **THEN** the builder opens at the biggest gap's line

#### Scenario: Unknown repertoire
- **WHEN** the overview request fails
- **THEN** a "Repertoire not found" state with a "Back to home" action is shown

#### Scenario: Learning entry point
- **WHEN** the repertoire has saved moves and none are due
- **THEN** "Continue learning" opens practice of all its moves; with due moves it opens practice of due moves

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

### Requirement: Repertoire browse tree
The web app SHALL show at `/repertoires/:id/browse` the whole saved repertoire as a collapsible move tree in which a
row is a chain of single-reply moves and a fork nests its replies one level deeper, each move linking to the builder
at its line.

#### Scenario: Default expansion
- **WHEN** the tree is shown with the "All lines" filter
- **THEN** forks nested less than 3 levels deep start expanded, deeper ones collapsed, and each caret toggles its fork

#### Scenario: Move labels
- **WHEN** a row starts with a Black move
- **THEN** it is labelled `N…san`; White moves inside a row are labelled `N.san` and other Black moves plain SAN

#### Scenario: Move markers
- **WHEN** a move is mine
- **THEN** it shows a mastery dot (new when unpractised or mastery 0, weak below 50%, learning below 85%, strong
  otherwise) and a due mark when due; a gap shows a "Gap" tag; a row shows its first move's incidence

### Requirement: Browse filters
The web app SHALL offer "All lines", "Gaps (n)" and "Due (n)" filters, where gaps count gap nodes and due counts due
moves that are mine, and a filter keeps matching nodes with all their ancestors fully expanded.

#### Scenario: Gaps filter
- **WHEN** the Gaps filter is selected
- **THEN** only gap nodes and their ancestors are shown

#### Scenario: Empty result
- **WHEN** no node matches
- **THEN** an empty state is shown ("Nothing saved yet" with a "Start building" action for All lines; "No gaps in
  your saved lines" / "Nothing due" otherwise)
