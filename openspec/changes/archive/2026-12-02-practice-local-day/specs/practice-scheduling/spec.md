## MODIFIED Requirements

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

### Requirement: Practice overview endpoint

The system SHALL answer `GET /api/practice/overview` with 200 and `dueCount` (due moves across every repertoire,
uncapped), `practicedToday` (today's count on the server's local calendar day), `dailyGoal` (from settings), `streak`
and `nextDueAt` (across every repertoire).

#### Scenario: Overview

- **WHEN** 4 own moves exist, one due in 2 days, one overdue since yesterday, two never reviewed, with practice on
  Nov 27, 29 and 30 (3 today) and default goal 10
- **THEN** the response is `{dueCount: 3, practicedToday: 3, dailyGoal: 10, streak: 2, nextDueAt: <yesterday>}`
