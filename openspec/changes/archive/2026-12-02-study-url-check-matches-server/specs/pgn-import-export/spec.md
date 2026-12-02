## MODIFIED Requirements

### Requirement: Study form
The web app SHALL enable "Import study" only when the trimmed URL is a Lichess study URL as accepted by the "Lichess study import" requirement, and SHALL send the trimmed URL.

#### Scenario: Not a study URL
- **WHEN** the field holds `https://lichess.org/abc`
- **THEN** the import button is disabled

#### Scenario: URL the server would reject
- **WHEN** the field holds `https://lichess.org/study/AbCd1234/XyZ98765/extra`, `https://lichess.org/study/AbCd12345` or `https://evil.org/lichess.org/study/AbCd1234`
- **THEN** the import button is disabled

#### Scenario: Chapter URL with surrounding whitespace
- **WHEN** the field holds ` https://lichess.org/study/AbCd1234/XyZ98765 `
- **THEN** the import button is enabled and `https://lichess.org/study/AbCd1234/XyZ98765` is sent
