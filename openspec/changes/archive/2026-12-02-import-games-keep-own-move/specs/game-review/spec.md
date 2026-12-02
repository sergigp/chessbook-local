# Spec Delta

## MODIFIED Requirements

### Requirement: Imported moves
The system SHALL skip moves already in the repertoire (same position and move) while still walking through them, and
store the other chosen moves as enabled, imported, and marked as mine or the opponent's. At my turn in a position where
the repertoire already has an own move (enabled or disabled), the system SHALL add no other own move and SHALL walk on
only through the stored own moves played at least `minGames` times.

#### Scenario: Stored first move
- **WHEN** the repertoire already holds `1.e4` and games repeat it
- **THEN** `1.e4` is not added again but the replies after it are

#### Scenario: Different own move already stored
- **WHEN** a White repertoire holds `1.e4 e5 2.Nf3` and three games went `1.e4 e5 2.Bc4 Nf6`
- **THEN** nothing is added (`added: 0`): neither `2.Bc4` nor the reply `2…Nf6`
