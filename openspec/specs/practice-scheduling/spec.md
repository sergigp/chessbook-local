# practice-scheduling Specification

## Purpose
Decides when each of the user's own repertoire moves must be practiced again. Every own move has a
spaced-repetition card scheduled with FSRS; answers are graded from mistakes and hints, and the resulting due dates
drive due counts, session queues, mastery, the daily goal and the practice streak.

## Requirements

### Requirement: Cards are per own move
The system SHALL keep at most one spaced-repetition card per own (user-side) repertoire move, and SHALL treat an own
move without a stored card as new and due immediately.

#### Scenario: New move is due
- **WHEN** an own move has never been answered in practice
- **THEN** it counts as due now and appears in the due queue

#### Scenario: Opponent moves have no cards
- **WHEN** the repertoire contains opponent moves
- **THEN** they are never graded, never counted as due and never asked

#### Scenario: Card removed with its move
- **WHEN** a repertoire move (or its repertoire) is deleted
- **THEN** its card and its review logs are deleted with it

### Requirement: Practicable moves
The system SHALL only consider own moves that are enabled and reachable from the starting position through enabled
moves of the same repertoire.

#### Scenario: Disabled move excluded
- **WHEN** an own move is disabled
- **THEN** it is not due, not asked and not part of mastery

#### Scenario: Unreachable move excluded
- **WHEN** an own move sits at a position that can only be reached through a disabled move
- **THEN** it is not due, not asked and not part of mastery

### Requirement: Due-ness is an exact instant
The system SHALL consider a card due when its due timestamp is less than or equal to the current instant (exact time,
not calendar day).

#### Scenario: Due at the same time of day
- **WHEN** a card was scheduled at 18:00 UTC for 3 days later
- **THEN** it is not due at 17:59 UTC on that day and is due from 18:00 UTC

#### Scenario: Overdue card
- **WHEN** a card's due timestamp is in the past
- **THEN** it is due

### Requirement: FSRS scheduling
The system SHALL schedule cards with FSRS at a desired retention of 0.9 with no intra-day learning steps, so every
review schedules the next one a whole number of days after the review instant.

#### Scenario: New move answered first try
- **WHEN** a new move is answered correctly without mistakes or hints at 2026-11-30T18:00Z
- **THEN** its card has 1 repetition and is due 2026-12-03T18:00Z

#### Scenario: New move answered with an opening hint
- **WHEN** a new move is answered correctly after a level-1 hint and no mistakes at 2026-11-30T18:00Z
- **THEN** it is graded Hard and becomes due 2026-12-02T18:00Z

### Requirement: Grade from mistakes and hints
The system SHALL grade a correct answer as Again when the prompt had two or more wrong attempts or the move was
revealed (hint level 2), as Hard when it had exactly one wrong attempt or an opening hint (hint level 1), and as Good
otherwise.

#### Scenario: Clean answer
- **WHEN** the move is played with no mistakes and no hint
- **THEN** it is graded Good

#### Scenario: One mistake
- **WHEN** the move is played after exactly one wrong attempt and no hint
- **THEN** it is graded Hard

#### Scenario: Two mistakes or revealed
- **WHEN** the move is played after two wrong attempts, or after the move was revealed
- **THEN** it is graded Again

### Requirement: Only correct answers update a card
The system SHALL update a card only when a correct move is played; wrong moves SHALL be logged but SHALL NOT change any
card.

#### Scenario: Wrong move
- **WHEN** the user plays a move that is not an own move at the prompted position
- **THEN** no card changes and a `wrong` review log is recorded for the prompted move

### Requirement: Every correct answer is a review
The system SHALL apply a review to the card only for the first correct answer of a move within a session; later correct
answers of the same move in that session (retries, or later passes in complete-lines modes) SHALL be logged with their
outcome but SHALL NOT change the card.

#### Scenario: Failed card retried in the same session
- **WHEN** a new move is revealed and answered (Again) at 2026-11-30T18:00Z, then answered cleanly when re-asked later
  in the session
- **THEN** its card has 1 repetition and stays due 2026-12-01T18:00Z, and both answers are logged (`revealed`, then
  `correct`)

#### Scenario: Mistake then clean retry
- **WHEN** a new move is answered after one wrong attempt (Hard) at 2026-11-30T18:00Z, then answered cleanly when
  re-asked later in the session
- **THEN** its card has 1 repetition and stays due 2026-12-02T18:00Z

#### Scenario: Next session reviews again
- **WHEN** a move graded in one session is answered correctly in a later session
- **THEN** that answer is applied as a review to its card

### Requirement: Review log
The system SHALL record one review log per answer with the move, the session, the review instant and an outcome:
`wrong` for a wrong move, `revealed` when hint level 2 was used, `hinted` when hint level 1 was used, `correct`
otherwise.

#### Scenario: Outcomes logged in order
- **WHEN** a session goes: clean answer, wrong move, correct answer, answer after opening hint, answer after reveal
- **THEN** logs read `correct`, `wrong`, `correct`, `hinted`, `revealed` in insertion order

### Requirement: Move incidence ordering
The system SHALL weight each own move by its incidence: the share of games reaching its position and continuing with
it, computed along the highest-incidence route from the start, where own moves split the parent's incidence evenly
among own siblings and opponent moves multiply it by their probability.

#### Scenario: Opponent probabilities known
- **WHEN** cached explorer data for the user's rating band says the opponent plays e5 in 60% and c5 in 40% of games
- **THEN** own moves after e5 weigh 0.6 and those after c5 weigh 0.4 of the parent incidence

#### Scenario: Opponent probabilities unknown
- **WHEN** no explorer data is cached for an opponent position
- **THEN** the repertoire's opponent moves there split the incidence evenly

#### Scenario: Opponent move absent from explorer data
- **WHEN** explorer data is cached for the position but does not list the repertoire's opponent move
- **THEN** that move and every own move behind it weigh 0

#### Scenario: Never uses the network
- **WHEN** probabilities are computed
- **THEN** only cached explorer data is read

### Requirement: Due queue
The system SHALL build the due queue from the due own moves of the scoped repertoires ordered by incidence (highest
first), optionally truncated to a limit.

#### Scenario: Ordered by incidence
- **WHEN** several own moves are due
- **THEN** the queue lists them by decreasing incidence

#### Scenario: Limit zero
- **WHEN** the limit is 0
- **THEN** the queue is empty

### Requirement: Daily goal cap
The system SHALL cap a new session's queue at the daily goal minus the moves practiced today (never below 0), unless
the session is started with `all`.

#### Scenario: Partly reached goal
- **WHEN** the daily goal is 3, 2 moves were practiced today and 4 moves are due
- **THEN** the session queues 1 move

#### Scenario: Practice all
- **WHEN** the session is started with `all: true` after the goal was already reached
- **THEN** every due move is queued

### Requirement: Daily activity counting

The system SHALL add one to today's practiced-moves count the first time a move is graded within a session, keyed by
the calendar day in the server's local time zone.

#### Scenario: Repeat in the same session

- **WHEN** a move is graded, retried and graded again in the same session
- **THEN** it adds 1 to today's count

#### Scenario: Non-due moves in complete-lines mode

- **WHEN** a complete-lines session asks own moves that were not due along the line
- **THEN** each first grading of them also counts toward today's total

#### Scenario: UTC day boundary

- **WHEN** the server runs in a UTC+2 zone and a move is practiced at 00:30 on 2026-12-01 local time (2026-11-30T22:30Z)
- **THEN** it counts toward day 2026-12-01

#### Scenario: Evening west of UTC

- **WHEN** the server runs in a UTC-8 zone and a move is practiced at 17:00 on 2026-11-30 local time (2026-12-01T01:00Z)
- **THEN** it counts toward day 2026-11-30

### Requirement: Streak

The system SHALL report the streak as the number of consecutive local calendar days (server time zone) with at least
one practiced move, ending today, or ending yesterday when nothing was practiced today yet.

#### Scenario: Ending today

- **WHEN** practice happened on Nov 28, 29 and 30 and today is Nov 30
- **THEN** the streak is 3

#### Scenario: Ending yesterday

- **WHEN** practice happened on Nov 28 and 29 and today is Nov 30
- **THEN** the streak is 2

#### Scenario: Broken

- **WHEN** the last practice was on Nov 27 and today is Nov 30
- **THEN** the streak is 0

#### Scenario: Zero-move day

- **WHEN** a day is stored with 0 practiced moves
- **THEN** it does not count toward the streak

#### Scenario: Local evening west of UTC

- **WHEN** the server runs in a UTC-8 zone, practice happened on Nov 28 only, and it is 23:30 on Nov 29 local time
  (Nov 30 07:30Z)
- **THEN** the streak is 1

#### Scenario: Across a DST change

- **WHEN** the server runs in a zone that leaves DST on Nov 1 (a 25-hour day), practice happened on Oct 30, 31 and
  Nov 1, and it is 23:30 on Nov 1 local time
- **THEN** the streak is 3

### Requirement: Mastery
The system SHALL compute mastery (0..1) as the incidence-weighted average, over every practicable own move in scope, of
min(1, stability / 30 days), counting never-reviewed moves as 0, and 0 when total incidence is 0.

#### Scenario: Nothing reviewed
- **WHEN** no move in scope has been reviewed
- **THEN** mastery is 0

#### Scenario: Fully consolidated
- **WHEN** every move in scope has stability of at least 30 days
- **THEN** mastery is 1

### Requirement: Next due date
The system SHALL report the next due date as the earliest due timestamp among practicable own moves in scope, using the
current instant for moves never reviewed, and omit it when the scope has no own moves.

#### Scenario: Overdue card
- **WHEN** one card is overdue since yesterday
- **THEN** the next due date is yesterday's timestamp (in the past)

#### Scenario: Unreviewed moves
- **WHEN** some move in scope has never been reviewed
- **THEN** the next due date is now

#### Scenario: Empty scope
- **WHEN** no repertoire in scope has own moves
- **THEN** no next due date is reported

### Requirement: Practice overview endpoint

The system SHALL answer `GET /api/practice/overview` with 200 and `dueCount` (due moves across every repertoire,
uncapped), `practicedToday` (today's count on the server's local calendar day), `dailyGoal` (from settings), `streak`
and `nextDueAt` (across every repertoire).

#### Scenario: Overview

- **WHEN** 4 own moves exist, one due in 2 days, one overdue since yesterday, two never reviewed, with practice on
  Nov 27, 29 and 30 (3 today) and default goal 10
- **THEN** the response is `{dueCount: 3, practicedToday: 3, dailyGoal: 10, streak: 2, nextDueAt: <yesterday>}`

### Requirement: Reset all learning
The system SHALL, on `POST /api/practice/reset`, delete every card, review log and practice session, keep daily
activity (and so the streak), and answer 204 with no body.

#### Scenario: Reset
- **WHEN** cards, logs, a session and today's activity exist and reset is requested
- **THEN** cards, logs and sessions are gone, today's activity is unchanged, and every move is new and due again

#### Scenario: Open session after reset
- **WHEN** a session was open when reset ran
- **THEN** further requests for it answer 404
