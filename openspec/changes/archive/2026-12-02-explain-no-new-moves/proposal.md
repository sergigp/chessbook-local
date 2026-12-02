# Proposal

## Why

When a PGN or study import adds nothing, the result says "Every move in this PGN is already in your repertoire, or none
of them are for your side." The importer adds both sides' moves, so the second half is never true, and when every game
or line was skipped (Chess960, illegal moves) the text points the user away from the real reason in the problems list.

## What Changes

- With no reported problems: "Every move in this PGN is already in your repertoire."
- With reported problems: "Every move that could be read is already in your repertoire. The problems below list the
  games and lines that were skipped."
- The "Your games" explanation is unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `pgn-import-export`: "Import result view" — states the "No new moves" explanation for PGN/study imports.

## Impact

- `apps/web/src/screens/import/import-screen.tsx` (`ImportResult`) and a small pure text helper with a test.
- No server, API or schema change.
