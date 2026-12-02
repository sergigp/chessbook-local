## MODIFIED Requirements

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
