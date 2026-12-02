## Context

`AutofillDialog.start` POSTs `gapLine` to `/moves` before running autofill (comment: "the server's autofill does not save the opponent reply leading to the gap"). The server's `fillGapFromStart` already saves every unsaved move of the gap's line with source `autofill` (covered by the "should autofill a gap with the most effective move and its needed replies" route test, where 1…e5 is stored as autofilled).

## Goals / Non-Goals

**Goals:** stop the client from storing gap lines as manual moves.

**Non-Goals:** reclassifying `manual` moves already stored by the old client (no data migration — we cannot tell them apart from moves the user really added); server changes.

## Decisions

- **Drop the client pre-save instead of checking its response.** The server already does it with the right source; checking the response would still store the reply as manual. Alternative "send `source: autofill` to `/moves`" would change the API for no gain.
- **Remove the `gapLine` prop** rather than keep it unused.
- **Resume / capped runs:** without the pre-save, a gap not yet saved is still found by the server's gap analysis (it is a gap candidate); when the first call runs out of lookups before reaching it, the server answers `remaining: true` instead of 404, so the run continues. A 404 on a later call still ends the run, as before.

## Risks / Trade-offs

- [A gap the builder shows but the server's analysis does not list, and whose position is not stored] → server answers 404 on the first call, shown as an error toast. Previously the pre-save hid this; both builder and server use the same coverage analysis, so this should not happen in practice.
- [Existing repertoires keep manual replies saved by the old client] → accepted; user can delete them by hand.
