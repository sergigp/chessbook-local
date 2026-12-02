## MODIFIED Requirements

### Requirement: End screen
The web app SHALL show "Practice complete!" with mastery %, moves practiced, first-try correct count with accuracy and
when the next practice is due; with nothing practiced it SHALL show "Daily goal reached" (offering Keep practicing,
which restarts with `all`) when moves are due now, otherwise "You’re all caught up" or a prompt to add moves. The
first-try line SHALL read "You got N move(s) right on the first try (X%)." so it is not mistaken for the in-session
count of correct answers.

#### Scenario: Goal reached
- **WHEN** a session ends immediately while moves are still due
- **THEN** the screen says "Daily goal reached" and offers Keep practicing

#### Scenario: Due wording
- **WHEN** the next due date is within a minute (or past)
- **THEN** it reads "now"; otherwise "in N minutes/hours/days" rounded

#### Scenario: First-try wording
- **WHEN** a session ends with 4 moves practiced and 1 answered cleanly at first try (after 6 correct answers in all)
- **THEN** the screen says "You got 1 move right on the first try (25%)."
