## MODIFIED Requirements

### Requirement: Study errors
The system SHALL answer 422 with `{ error: "Lichess study <url> not found" }` when Lichess reports the study as missing (404) or forbidden (403), and SHALL fail the request as an unexpected failure (500 with `{ error: "Internal server error" }`) when Lichess answers any other error status.

#### Scenario: Unknown study
- **WHEN** Lichess returns 404 for the study
- **THEN** the response is 422 and nothing is imported

#### Scenario: Lichess failure
- **WHEN** Lichess returns 500
- **THEN** the response is 500 with `{ error: "Internal server error" }` and nothing is imported
