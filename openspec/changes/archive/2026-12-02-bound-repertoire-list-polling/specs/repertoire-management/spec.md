## MODIFIED Requirements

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
