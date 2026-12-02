## MODIFIED Requirements

### Requirement: Pending explorer data
The system SHALL queue a background fetch for each missing explorer source of the reported position, except a source
whose fetch failed less than a minute ago, and SHALL set `pending` to true while any such fetch is queued or in flight.

#### Scenario: No data yet
- **WHEN** the explorer has no data for the initial position
- **THEN** the report is 200 with `pending: true` and no candidates
- **AND** background fetches are queued for the band explorer (with the current rating band) and the masters explorer

#### Scenario: Deduplicated background fetches
- **WHEN** a background fetch is requested for a resource that is already queued, in flight, or cached
- **THEN** no additional network request is made for it

#### Scenario: Recently failed source
- **WHEN** every missing explorer source of the position failed to fetch less than a minute ago
- **THEN** the report is answered from cached data with `pending: false` and no fetch is queued for those sources

### Requirement: Explorer failure handling
The system MUST treat explorer failures (network error, non-success status) as missing data rather than errors, and
SHALL log a single warning per outage until the next successful request. After a failed fetch the system SHALL NOT
request the same resource from Lichess again for 1 minute.

#### Scenario: Offline
- **WHEN** Lichess is unreachable for several requests
- **THEN** each lookup yields no data and only one warning is logged

#### Scenario: Unauthorized
- **WHEN** Lichess answers 401
- **THEN** the lookup yields no data and the warning suggests checking `LICHESS_TOKEN`

#### Scenario: Back-off after a failure
- **WHEN** a lookup or background fetch of a resource fails and the same resource is looked up or prefetched again
  within a minute
- **THEN** it yields no data without a network request, and it is not pending

#### Scenario: Retry after the back-off
- **WHEN** a resource is looked up more than a minute after its fetch failed
- **THEN** it is requested from Lichess again
