# Proposal

## Why

The model games endpoints wait for Lichess without a time budget: offline, or while the shared rate limiter is paused
after HTTP 429 (60 s per retry, up to 3 retries) or busy with background prefetches, a request can hang for minutes.
The game endpoint then answers 404 "Model game not found" for every failure (offline, 5xx, 401, 429), so a temporary
outage is reported as a game that does not exist.

## What Changes

- `GET /api/positions/model-games` waits for the masters explorer at most the network budget (2.5 s, as plans and the
  position report already do); past it, it answers from the cache (empty list when nothing is cached) while the fetch
  continues in the background.
- `GET /api/positions/model-games/:id` waits for the masters PGN at most the network budget, with the fetch continuing
  in the background so a retry is served from the cache.
- `GET /api/positions/model-games/:id` answers 404 only when Lichess says the game is unknown; when the PGN cannot be
  obtained (offline, error status, rate limited, budget exceeded) it answers **503** with
  `{ "error": "Model game is unavailable" }`. **BREAKING** (API status code for unavailable games: 404 → 503).

## Capabilities

### New Capabilities

### Modified Capabilities

- `model-games-and-plans`: model game list and game endpoints get a network budget; the game endpoint distinguishes an
  unknown game (404) from an unavailable one (503).

## Impact

- Server: `domain/services/model-game-finder.ts`, `application/http/positions.ts`, explorer client
  (`masterGamePgn` reports "unknown" separately from "unavailable"), its fake, `main.ts` wiring.
- Shared contract: `packages/domain/src/explorer/errors.ts` gains a `ModelGameUnavailable` error (additive).
- Web: no change needed; the viewer already shows "This game could not be loaded." for any failed detail request.
