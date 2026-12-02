# Design

## Context

`createApp` installs one `onError` handler: `HTTPException` keeps its status and message, everything else is logged and
answered as 500 with `error.message`. Domain errors never reach it: routers map `Result` errors to 4xx themselves.

## Goals / Non-Goals

**Goals:** no internal error text in a 500 body; keep full logging.

**Non-Goals:** error codes or ids for correlating logs; changing any 4xx message; web changes.

## Decisions

- **Generic text `Internal server error`.** Alternative: keep messages for an allow-list of "safe" errors (e.g. the
  Lichess status error). Rejected: the web already replaces 5xx study errors with its own text, and an allow-list is easy
  to get wrong.
- **`HTTPException` keeps its message**, including 5xx ones: they are thrown deliberately with user-facing text (e.g.
  malformed JSON from the validator).
- **Logging unchanged** (`console.error(error)`), so the real cause stays visible in the server output.

## Risks / Trade-offs

- [Less detail in the UI for unexpected failures] → full error stays in server logs; these failures are bugs anyway.
