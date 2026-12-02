# practice-sessions Specification

## Purpose
Runs spaced-repetition practice sessions: the user is shown a position reached through their repertoire and must play
their own move. Sessions are persisted server-side so they can be resumed, support three modes (individual moves,
complete lines, complete lines asking each move once), re-ask failed moves, offer two hint levels, and end with a
summary. The web practice screen drives the session and sequences board feedback.

## Requirements

### Requirement: Start session endpoint
The system SHALL start a session on `POST /api/practice/sessions` with optional `repertoireId`, `mode`
(`individual` | `lines-every-time` | `lines-once-per-session`) and `all` (boolean), answering 201 with the first step;
an unknown repertoire SHALL answer 404 `{error: "Repertoire <id> not found"}` and an invalid body 400.

#### Scenario: Start over the default scope
- **WHEN** a session is started with an empty body
- **THEN** it practices every repertoire in the saved practice mode and the response is 201 with status `prompt`

#### Scenario: Unknown repertoire
- **WHEN** `repertoireId` names no repertoire
- **THEN** the response is 404 `{error: "Repertoire nope not found"}`

#### Scenario: Invalid mode
- **WHEN** `mode` is not one of the three modes
- **THEN** the response is 400

### Requirement: Session scope
The system SHALL scope a session to one repertoire when `repertoireId` is given and to every repertoire otherwise,
queueing due moves across all scoped repertoires by incidence and switching board side per prompted repertoire.

#### Scenario: Every repertoire
- **WHEN** a white repertoire has 1.e4 and a black one has 1.e4 e5, both new, and no repertoire is given
- **THEN** the first prompt is in the black repertoire after `e2e4` with side black, and after answering it jumps to
  the white repertoire at the start position with side white

#### Scenario: Mode falls back to settings
- **WHEN** no mode is given
- **THEN** the session uses the `practiceMode` setting

### Requirement: Nothing to practice
The system SHALL create the session already finished when the queue is empty, returning a `done` step with a summary of
0 practiced moves, the scope's mastery and next due date.

#### Scenario: Nothing due
- **WHEN** every own move is due later and a session starts
- **THEN** the response is 201 with status `done`, summary `practiced: 0, correct: 0, accuracy: 0` and `nextDueAt` the
  earliest due date

#### Scenario: Daily goal already met
- **WHEN** today's practiced count already reaches the daily goal and `all` is not set
- **THEN** the session is created finished with `nextDueAt` now (moves are still due)

### Requirement: Practice step
The system SHALL describe each session state as a step with `sessionId`, `status` (`prompt` | `done`), `mode`,
`repertoireId`, `side`, `line` (UCI moves from the start shown on the board), `openingName` (deepest known opening along
the line), `dueRemaining`, `correct`, `wrong`, `lastResult`, `wrongUci`, `hintLevel` and, when done, `summary`; the step
SHALL never reveal the expected move.

#### Scenario: Due remaining includes the current move
- **WHEN** a session starts with 4 due moves
- **THEN** `dueRemaining` is 4 while the first is being asked, and drops by one only when a queued move is answered
  correctly without being re-queued

### Requirement: Read session endpoint
The system SHALL answer `GET /api/practice/sessions/:id` with 200 and the session's current step (open or finished), or
404 `{error: "Practice session <id> not found"}`.

#### Scenario: Resume
- **WHEN** a wrong answer was given and the session is read again
- **THEN** the step equals the one returned by that answer

#### Scenario: Unknown session
- **WHEN** the id does not exist
- **THEN** the response is 404 `{error: "Practice session nope not found"}`

### Requirement: Answer endpoint
The system SHALL accept `POST /api/practice/sessions/:id/answers` with `{uci}` and answer 200 with the next step; a
malformed UCI SHALL answer 400, an unknown session 404, a finished session 409
`{error: "Practice session <id> is finished"}`, and a session whose repertoire no longer exists 404.

#### Scenario: Finished session
- **WHEN** an answer is posted to a finished session
- **THEN** the response is 409 `{error: "Practice session id-1 is finished"}`

#### Scenario: Malformed move
- **WHEN** `uci` is `castle`
- **THEN** the response is 400

### Requirement: Correct answer
The system SHALL accept as correct any enabled own move of the prompted repertoire at the shown position (comparing in
standard UCI, so king-takes-rook castling notation is normalised), grade that move's own card, count it in `correct`,
set `lastResult: correct`, and play it on the board.

#### Scenario: Alternative own move
- **WHEN** the repertoire has both 1.e4 and 1.d4, e4 is asked and the user plays d4
- **THEN** d4 is accepted and graded on its own card, while e4 stays pending

### Requirement: Wrong answer
The system SHALL treat any other move as a mistake: increment `wrong` and the prompt's wrong attempts, set
`lastResult: wrong` and `wrongUci` to the played move, keep the same position and prompt, and log a `wrong` review.

#### Scenario: Wrong move
- **WHEN** b1c3 is played where g1f3 is expected
- **THEN** the step keeps the same line with `wrong: 1`, `lastResult: wrong`, `wrongUci: b1c3`

### Requirement: Retry failed moves
The system SHALL re-queue a correctly answered move at the end of the session when its prompt had a wrong attempt or a
reveal (hint level 2), at most 2 times per move per session; an opening hint alone SHALL NOT re-queue it.

#### Scenario: Re-asked at the end
- **WHEN** Nf3 is answered after a mistake
- **THEN** it is asked again after the remaining queued moves

#### Scenario: Retry cap
- **WHEN** the only move is revealed and answered three times in a row
- **THEN** the session is still prompting after the first two answers and done after the third

### Requirement: Individual moves mode
The system SHALL, in `individual` mode, after a correct answer continue with an opponent reply (picked randomly, weighted
by its probability) that leads to a position where a pending non-retry move is due; when no such reply exists it SHALL
jump to the first pending move, showing the highest-incidence route to its position.

#### Scenario: Weighted reply
- **WHEN** after 1.e4 both e5 (60%) and c5 (40%) lead to a due Nf3 and the random draw is 0.7
- **THEN** the board shows e4 c5 and asks Nf3 there, then jumps to e4 e5

### Requirement: Complete-lines modes
The system SHALL, in `lines-every-time` and `lines-once-per-session` modes, practice a whole line from the start to a
leaf through the next pending move, auto-playing opponent moves and asking every own move along it (due or not),
preferring at each branch moves that are pending, then moves leading to pending moves, then the most likely ones.

#### Scenario: Every own move of the line
- **WHEN** only Bc4 of 1.e4 e5 2.Nf3 Nc6 3.Bc4 is due in `lines-every-time`
- **THEN** e4, Nf3 and Bc4 are each asked and graded, and the summary reports 3 practiced

#### Scenario: Alternative changes the line
- **WHEN** the user plays a different own move than the planned one
- **THEN** the line is re-planned from the played move to a leaf

#### Scenario: Retries are asked directly
- **WHEN** a re-queued move comes up
- **THEN** it is asked directly at its position rather than replaying the line

### Requirement: Once per session
The system SHALL, in `lines-once-per-session` mode, auto-play own moves already answered correctly in the session.

#### Scenario: Shared first move
- **WHEN** lines 1.e4 e5 2.Nf3 and 1.e4 c5 2.Nf3 are practiced and e4 was answered
- **THEN** the second line starts at e4 c5 with e4 auto-played

### Requirement: Hint endpoint
The system SHALL, on `POST /api/practice/sessions/:id/hint`, raise the prompt's hint level by one (max 2), persist it and
answer 200 with `{level, openingName?, note?}` at level 1 and additionally `{uci, san}` of the expected move at level 2;
unknown session 404, finished session 409.

#### Scenario: Opening hint
- **WHEN** a hint is requested for Bc4 with a note "Aim at f7" on that move
- **THEN** the response is `{level: 1, openingName: "Italian Game", note: "Aim at f7"}`

#### Scenario: Reveal
- **WHEN** a second hint is requested
- **THEN** the response includes `uci` and `san` of the expected move

#### Scenario: Opening name source
- **WHEN** the position after the expected move has a known opening name
- **THEN** that name is used, otherwise the deepest known opening along the line plus the move

### Requirement: Session completion and summary
The system SHALL finish a session when no prompt remains and store a summary: `practiced` (distinct moves graded),
`correct` (moves whose first answer this session was Good), `accuracy` (correct / practiced, 0 when none), `mastery`
and `nextDueAt` of the scope after grading.

#### Scenario: Summary
- **WHEN** 4 moves were practiced and only one was answered cleanly at first try
- **THEN** the summary has `practiced: 4, correct: 1, accuracy: 0.25`

### Requirement: Moves changed mid-session
The system SHALL drop pending moves that are no longer practicable when advancing to the next prompt.

#### Scenario: Move disabled mid-session
- **WHEN** a pending move is disabled before it is reached
- **THEN** it is never asked

### Requirement: Practice screen URL
The web app SHALL serve practice at `/practice?repertoireId=&mode=&all=&session=`, start a session on load (passing the
saved mode when the URL has none), store the new session id in `session` (replacing history) and resume that session on
reload.

#### Scenario: Reload resumes
- **WHEN** the user reloads during a session
- **THEN** the same session continues from its current step

#### Scenario: Load failure
- **WHEN** the session cannot be started or resumed
- **THEN** a "This practice session can’t be opened" message offers to start a new session

### Requirement: Board feedback sequencing
The web app SHALL, after a correct answer, animate straight into the next prompt when the new line extends the played
one; otherwise hold the played move for 650 ms and then jump, replaying at most the last 6 plies of the new line beyond
the shared prefix (no replay when the side changes or the session is done).

#### Scenario: Wrong move flash
- **WHEN** an answer is wrong
- **THEN** the move is flashed red, taken back, and the same position is asked again

#### Scenario: Jump to another line
- **WHEN** the next prompt does not extend the played line
- **THEN** the played move is held, then the board resets to the replay base and animates to the new position

### Requirement: Pause after move
The web app SHALL, after a correct answer, wait for Continue (button or Space) instead of advancing automatically when
the `pauseAfterMove` setting is `always`, or `mistakes` and the prompt had a mistake or hint.

#### Scenario: Pause after mistakes
- **WHEN** the setting is `mistakes` and the move was answered after a wrong attempt
- **THEN** the screen shows "Correct! Take a moment, then continue." until Continue

### Requirement: Practice screen controls
The web app SHALL show due/correct/wrong counters, a hint button ("give me a hint", then "show me the answer", disabled
once revealed) with an arrow for the revealed move, keyboard shortcuts H (hint), Space (continue) and Esc (leave), a
mode switcher before the first answer that restarts the session and saves the chosen mode, and a leave confirmation
once something was answered.

#### Scenario: Mode switch before answering
- **WHEN** the user switches to complete lines before answering anything
- **THEN** the setting is saved and a new session starts in that mode

#### Scenario: Leave mid-session
- **WHEN** the user presses Esc after answering at least once
- **THEN** a "Leave practice?" dialog asks for confirmation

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
