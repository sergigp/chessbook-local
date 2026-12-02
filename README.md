# Chessbook local

A local clone of [chessbook.com](https://chessbook.com): build your White and Black opening repertoires from real
games at your rating, find the gaps, drill them with spaced repetition and check your online games against them.

## Run

```bash
pnpm install
pnpm start          # builds the web app and serves everything on http://127.0.0.1:4317
pnpm dev            # development: API on :4317, Vite on http://localhost:5173
```

Configuration lives in `.env.local` (gitignored):

| Variable | Purpose |
|---|---|
| `LICHESS_TOKEN` | Lichess personal token (no scopes needed). Required for rating-band stats, Lichess games and studies. |
| `CHESSCOM_USERNAME` / `LICHESS_USERNAME` | Pre-fill your usernames before onboarding (also editable in Settings). |
| `STOCKFISH_PATH` | Optional local Stockfish binary for server-side evals (cloud eval + in-browser engine otherwise). |
| `DATABASE_PATH` | SQLite file, default `data/chessbook.sqlite`. Back this file up: it holds your repertoires and reviews. |
| `WEB_DIST_DIR` | Built web app to serve, default `apps/web/dist` (served only if it exists). |
| `LICHESS_EXPLORER_URL` / `LICHESS_API_URL` / `CHESSCOM_API_URL` | Base URLs of the external services; only change them to point at local stubs (browser tests). |

## Docker (NAS)

The image is published to `ghcr.io/sergigp/chessbook-local` (`:edge` from main, `:latest` from `vX.Y.Z` tags,
amd64 + arm64). Save as `compose.yaml` and run `docker compose up -d`:

```yaml
services:
  chessbook:
    container_name: chessbook
    image: ghcr.io/sergigp/chessbook-local:latest
    restart: always
    ports:
      - 4317:4317
    environment:
      - LICHESS_TOKEN=your-lichess-token
      - PUID=1000
      - PGID=1000
      - TZ=Europe/Madrid
    volumes:
      - /path/on/host/chessbook:/data
```

`/data` holds the SQLite database. Stockfish is bundled for server-side evals.

## Features
- Builder with Lichess stats for your rating band, master share, engine eval, `?!` / `?` / hidden-gem badges, plans,
  model games, auto-played opponent replies.
- Coverage ("% complete"), biggest gaps and autofill (effectiveness / soundness / learnability).
- Spaced-repetition practice (FSRS): individual moves or complete lines, hints, re-asked mistakes, daily goal, streak.
- Chess.com + Lichess game sync: opening mistakes, unprepared opponent moves, performance by opening, build a
  repertoire from the moves you actually play.
- PGN / Lichess study import, PGN export.

## Development
`pnpm check` runs typecheck, lint and tests. `scripts/run-tests.sh --all` runs every suite with compact output, the
same way CI does (`--lint`, `--unit`, `--web`, `--e2e`, `--coverage`, `--ci`; see `--help`). `--mutation` runs
mutation testing (StrykerJS) of the domain code, incrementally; slow, so not part of `--all`/`--ci` (weekly CI job).
Architecture and the original spec are in `PLAN.md`; conventions in `CLAUDE.md`.
