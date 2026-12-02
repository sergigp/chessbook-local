## MODIFIED Requirements

### Requirement: Import result view
The web app SHALL replace the form with a result showing "<n> move(s) added" or "No new moves" (with an explanation that points to the problems list when any were reported), the games read, moves added and alternatives kept (conflicts), a collapsible list of the reported problems when there are any, and actions "Back to the repertoire", "Open the builder" and "Import more"; after a successful import it refreshes the repertoire list, practice overview and games review data.

#### Scenario: Problems listed
- **WHEN** the report has two errors
- **THEN** a collapsed "2 problems while importing" section lists them

#### Scenario: Import more
- **WHEN** the user chooses "Import more"
- **THEN** the form is shown again

#### Scenario: Nothing new and nothing skipped
- **WHEN** a PGN import reports `movesAdded: 0` and no errors
- **THEN** "No new moves" is shown with "Every move in this PGN is already in your repertoire."

#### Scenario: Nothing new because games were skipped
- **WHEN** a PGN import reports `movesAdded: 0` and one error (for example an unsupported Chess960 game)
- **THEN** "No new moves" is shown with "Every move that could be read is already in your repertoire. The problems below list the games and lines that were skipped." and the problem is listed
