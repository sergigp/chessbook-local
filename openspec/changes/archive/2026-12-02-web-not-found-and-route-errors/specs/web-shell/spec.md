## MODIFIED Requirements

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
