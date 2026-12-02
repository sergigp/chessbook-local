## MODIFIED Requirements

### Requirement: Autofill run

The web app SHALL, for a gap, call autofill with that gap without saving any move itself (the server saves the moves leading to the gap as autofilled), calling it repeatedly while the server reports `remaining`, up to 60 calls, refreshing repertoire data every 3 calls; a 404 after the first call ends the run. Stop cancels after the current call, and the result is toasted ("Autofill added N moves", "… before you stopped it", or "Nothing to autofill here").

#### Scenario: Call cap

- **WHEN** the server keeps answering `remaining: true`
- **THEN** the run stops after 60 calls

#### Scenario: Failure

- **WHEN** a call fails
- **THEN** the run stops and the error message is shown

#### Scenario: Reply leading to the gap is autofilled

- **WHEN** a white repertoire has 1.e4 e5 2.Bc4 and the gap after 1.e4 c5 is autofilled from the builder
- **THEN** the web app sends no request to save moves, and 1…c5 is stored with source `autofill`, so "Remove autofilled moves" removes it
