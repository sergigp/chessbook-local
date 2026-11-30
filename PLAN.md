# Chessbook-local — build plan

Local browser app cloning chessbook.com: build White/Black opening repertoires guided by real-game statistics,
find gaps, memorise them with spaced repetition, and check your online games against them. Single user, no account,
runs on `localhost`.

---

## 1. What chessbook.com does (observed 2026-11-30, guest session)

### 1.1 Onboarding
1. Rating step: slider (default 1500), **platform** (Chess.com / Lichess / FIDE / USCF), **time control** (Blitz…).
   Stored as `ratingSystem`, `singleElo`, `eloRange` (±100, e.g. `1400-1600`), normalised to a Lichess band.
2. "Add your first move": candidate list, each row = SAN, opening name, 1-line description. "Show stats" toggles
   **Masters %**, **Eval** (Stockfish, pawns), **Peer results** (W/D/L bar, Lichess games in the user's band).
3. After each of my moves the app **auto-plays the opponent's most common reply** and asks for mine
   ("Choose a response to 2…Nc6"). Rows sorted by popularity; badges `?!` (eval clearly worse) and `Hidden gem`
   (rare move with notably high peer score). "Show more" reveals the tail.
4. "Let's practice what you've added" → first practice session (1.4).
5. Connect Lichess / Chess.com (skippable), create account (skippable), "Now let's fill in the gaps" → home.

### 1.2 Home
Repertoires ("White openings 3% complete", "Black openings Not started", "Add new"); Daily tasks (day streak,
"Practice moves — N practiced", daily goal 10); Review your online games ("Correct your opening mistakes",
"View performance by opening"); header: Analyze, Settings.

### 1.3 Repertoire page / builder
- Overview: **% complete** (coverage), "Autofill remaining gaps", "Continue building (N saved)", **% mastered**,
  "Continue learning (Due in 1 day)", Stats **Effectiveness / Soundness / Learnability** + total (159/300), Settings.
- Builder: breadcrumb `White openings > Build > 3% complete`; at my-turn positions my saved move(s) with
  **Remove / Disable**, "Add an alternative move", "Go to your biggest gap". Opponent turn → jumps to next reply.
- **Biggest gap**: needed my-turn position with no saved move, max incidence (after 1.e4: 1…c5).
- Under board: opening name, clickable move list, **Plans** (sentences + arrows: "White typically castles kingside",
  "The knight on f3 generally recaptures the pawn on d4"…), **Analyze** (external board).
- "Add / edit notes" per move.
- **Autofill this gap**: distribute **6 points** among Effectiveness ("more wins"), Soundness ("less risk"),
  Learnability ("more intuitive moves"); undoable (moves tagged autofill).
- Repertoire settings: Name, **Import** (PGN file, Lichess study, your Lichess games, your Chess.com games),
  **Export to PGN**, per-repertoire coverage threshold, Danger zone: Remove autofilled moves, Trim unnecessary moves,
  Delete.

### 1.4 Practice
- Header `Practicing moves` + **N Due**, ✓, ✗. Prompt "Play the correct move on the board", move list shows `2. ＿`.
- Opponent moves auto-played; I drag my repertoire move.
- **Correct** → due−1, ✓+1, opponent replies, continue down the line.
- **Wrong** → shown, taken back, ✗+1, retry same position; card **re-queued** — at session end the app jumps straight
  to that position and asks again.
- **Hint** 2 levels: opening name + description → "show me the answer" = arrow; user must still play it. "Edit note".
- End screen: "Practice complete! X% mastered", moves practiced, correct % , "next practice due in N days".
- Modes: **Individual moves** | **Complete lines (every time)** | **Complete lines (once per session)**.
  Settings: daily goal (10), pause after playing a move (Never…).

### 1.5 Settings
Rating, **Cover positions seen in 1 in N games** (Standard 150, Advanced 200, Tournament ready 300, Bulletproof 400…),
connected accounts, model games source, practice settings, board appearance/animation/sound, reset learning.

### 1.6 Wire data model (`add_moves`, `fetchPositionReportAndAnnotations`)
- `positionResponses: {[epd]: Move[]}`, `Move = {sanPlus, epd, epdAfter, mine, srs, needed, incidence, source,
  isDisabled}`; **opponent moves stored too** (`mine:false`, `srs:null`).
- SRS on my moves: `{dueAt, difficulty (init 0.3), interval (days), firstReview}`; after first correct → interval 2.
- Grade: `coverage`, `gaps: epd[]`, `biggestMiss {lines, incidence}`, `characteristics {effectiveness, soundness,
  learnability, sharpness, eval, expectedResults}`.
- Position report: `results`, `masterResults`, `stockfish {eval, mate}`, `plans[] {fromSquare,toSquare,san,side,
  occurences}`, `suggestedMoves[] {sanPlus, epdAfter, incidence, moveProbability, results, masterResults, stockfish,
  annotation}`.
- Stockfish runs in the browser (wasm); the rest server-side.

---

## 2. Scope — all tonight

**v1**: repertoires (White, Black, custom), builder with stats, coverage/gaps/biggest gap, autofill, plans,
practice (3 modes, hints, re-queue, FSRS), mastery %, home with daily goal + streak, PGN/Lichess-study import,
PGN export, settings, live engine eval.

**v2 (also tonight)**: **game review** — sync recent Lichess + Chess.com games by username, find where each game left
the repertoire (my deviation = mistake → card due now; opponent novelty above threshold = gap), "Correct your opening
mistakes" drill, **performance by opening** (W/D/L per repertoire line); **model games** (master games through the
current position, step-through viewer); **repertoire browser** (tree of lines with incidence / mastery per node).

Out: accounts, sync, payments, mobile, LLM move descriptions (opening name + plans instead; hook left for later).

UX bar: feels like Chessbook — dark theme, board left / panel right, smooth chessground animation, move sounds,
keyboard-first (←/→, `h` hint, `Esc` back), no spinners blocking the board (stats/eval stream in), instant optimistic
move saving.

---

## 3. Architecture

Do we need a backend? Strictly no (explorer has CORS, Stockfish runs in wasm, IndexedDB could store data). We use a
**thin local TS backend** anyway because: the repertoire + SRS history must survive browser data clears (SQLite file,
easy backup); the token stays out of the browser; explorer/eval caching is shared and persistent; game sync and
coverage/autofill (hundreds of explorer calls with rate limiting) run better as server jobs.

| Concern | Choice |
|---|---|
| Monorepo | pnpm workspaces: `packages/domain`, `apps/server`, `apps/web` |
| Server | Node 25, **Hono** + `@hono/node-server`, `@hono/zod-validator`, **Zod 4**, **better-result**, **Kysely** + **better-sqlite3** (WAL), file `data/chessbook.sqlite` |
| Shared | `packages/domain`: Zod schemas/types/errors used by server + web, plus pure chess helpers on **chessops** |
| Web | Vite + React 19 + TS, react-router 7, TanStack Query, `hono/client` RPC (`AppType`), CSS modules + CSS vars |
| Board | `@lichess-org/chessground` 10 + chessops (legal dests, SAN) |
| Engine | browser: `stockfish` npm (lite single-thread wasm) in a Web Worker for the live eval bar; server: `Evaluator` port = Lichess **cloud-eval** API, fallback local `stockfish` binary if `STOCKFISH_PATH` set, else unknown |
| SRS | **ts-fsrs** (FSRS-5) |
| Stats | Lichess explorer `/lichess` (Bearer `LICHESS_TOKEN` from `.env.local`, verified working) + `/masters` |
| Openings | `lichess-org/chess-openings` TSVs (CC0) vendored in `apps/server/assets/openings/` |
| Tests | vitest (+ fast-check for pure core), Playwright smoke suite in `smoke-tests/` |
| Dev | `pnpm dev` runs server :4317 + Vite :5173 (proxy `/api`) ; `pnpm check` = typecheck + lint + test |

Conventions: follow `~/.claude/skills/typescript-architect/SKILL.md` exactly (layers, file naming, Result errors,
real SQLite in tests, hand-written fakes, `it('should …')`). Deliberate deviation: `packages/domain` may depend on
`chessops` (chess rules are a language-extension-like lib).

### 3.1 Layout
```
packages/domain/src/
  chess/       epd.ts uci.ts san.ts side.ts line.ts (chessops helpers: normalise EPD, play line → positions)
  repertoire/  repertoire.ts repertoire-id.ts repertoire-move.ts note.ts coverage-threshold.ts errors.ts
  practice/    practice-mode.ts practice-session.ts practice-step.ts hint.ts errors.ts
  explorer/    position-report.ts candidate-move.ts results.ts plan.ts
  games/       game.ts game-review.ts opening-performance.ts
  settings/    settings.ts rating.ts
apps/server/src/
  main.ts                      composition root
  application/http/            app.ts settings.ts repertoires.ts positions.ts practice.ts imports.ts games.ts
  domain/<aggregate>/…         entities, pure functions (graph, coverage, autofill, plans, scheduler, deviation)
  domain/services/             one file per use case
  infrastructure/repositories/ sqlite-*-repository.ts, lichess-explorer-client.ts, cloud-eval-evaluator.ts,
                               lichess-game-source.ts, chesscom-game-source.ts, tsv-opening-book.ts
  infrastructure/shared/       database.ts migrations/ test-database.ts clock.ts id-generator.ts transactor.ts
                               rate-limiter.ts
apps/web/src/
  app/ (router, layout, theme, api client, query keys)  board/ (Chessboard, EvalBar, MoveList, arrows, sounds,
  stockfish worker)  screens/ onboarding home repertoire builder practice browse games model-games settings
smoke-tests/
```

### 3.2 Identifiers
**EPD** = FEN minus clocks, ep square only when an ep capture is legal (chessops normalisation). All positions keyed by
EPD → transpositions merge. Moves identified by UCI; SAN for display.

---

## 4. Data model (SQLite, Kysely migrations)

```sql
settings(key PK, value_json)                              -- rating, platform, timeControl, coverageThreshold,
                                                           -- practiceMode, dailyGoal, sound, usernames, onboarded
repertoire(id PK, name, side, coverage_threshold NULL, created_at)
repertoire_move(id PK, repertoire_id FK CASCADE, epd, uci, san, epd_after, mine INT, source 'manual'|'autofill'|'import',
                disabled INT, created_at, UNIQUE(repertoire_id, epd, uci))
note(repertoire_id, epd, uci, text, PRIMARY KEY(repertoire_id, epd, uci))
srs_card(move_id PK FK CASCADE, state, stability, difficulty, due_at, last_review_at, reps, lapses, scheduled_days)
review_log(id PK, move_id, reviewed_at, outcome 'correct'|'wrong'|'hinted'|'revealed', session_id)
practice_session(id PK, state_json, created_at, finished_at NULL)
explorer_cache(source 'lichess'|'masters', epd, band, json, fetched_at, PRIMARY KEY(source, epd, band))
eval_cache(epd PK, cp NULL, mate NULL, depth, best_uci, multipv_json, source, computed_at)
game(id PK, source 'lichess'|'chesscom', url, played_at, my_side, white, black, result, time_class, pgn,
     repertoire_id NULL, deviation_ply NULL, deviation_kind 'mine'|'opponent'|'none' NULL, expected_uci NULL,
     opening_epd NULL)
daily_activity(date PK, moves_practiced)
```

---

## 5. Algorithms (pure functions in server domain, property-tested)

### 5.1 Position report
`GET /repertoires/:id/position?line=e2e4,e7e5` → board EPD, side to move, opening name (longest prefix), my saved
moves, walked opponent replies, notes, and candidates = union(lichess band moves, masters moves), each:
`san, uci, epdAfter, openingName, moveProbability (band), masterShare, peer {w,d,l} for mover, eval, badges,
inRepertoire`. Badges: `?!` if `bestEval − eval ≥ 70cp` (`?` ≥ 150); `Hidden gem` if `moveProbability < 3%`,
games ≥ 200, peerScore ≥ best-popular peerScore + 3pp, no `?!`. Sorted by moveProbability (masters share tiebreak).
Evals come from eval cache; missing ones are queued and the client refetches (TanStack `refetchInterval` while any
eval is pending).

### 5.2 Incidence, gaps, coverage
- Walk from start. My move: child incidence = parent (alternatives split evenly). Opponent move m:
  `incidence(child) = incidence(parent) × P(m)` from band explorer.
- `threshold = repertoire.coverage_threshold ?? settings (1/150)`. Position **needed** iff incidence ≥ threshold.
- **Gap** = needed my-turn position with no enabled saved move (includes every explorer opponent reply ≥ threshold
  after my last saved move).
- **Coverage** `cov(my) = cov(child via my move)` (0 for gap);
  `cov(opp) = Σ P(m)·(incidence(child) < threshold ? 1 : cov(child)) + P(unlisted)`. (~3% for
  `1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.d3` — golden test against recorded explorer fixtures.)
- Biggest gap + top gaps list `{epd, line, incidence}`.
- Computed by a `CoverageCalculator` service over the explorer port (cache-first); result memoised per repertoire
  version; explorer misses fetched in background with rate limiter, overview shows "updating…".

### 5.3 Autofill
Weights `(e,s,l)`, sum 6. At my turn score candidates with ≥ 50 games, no `?`:
`effectiveness = peerScore`, `soundness = −max(0, bestEval − eval)`, `learnability = band popularity + masters share`
(each min-max normalised among candidates). Save argmax (`source='autofill'`), expand opponent replies ≥ threshold,
recurse until below threshold or 24 plies. "Autofill remaining gaps" loops over gaps (biggest first, cap N calls per
request, progress via polling). "Remove autofilled" deletes autofill moves + orphans. "Trim" removes subtrees below
threshold/2 (dry-run count first). Stats = incidence-weighted averages of the three scores ×100, total /300.

### 5.4 Plans
From masters explorer, follow the most-played line 12 plies from the position (cached), count my side's
`(piece, to)` and castling; template sentences ("White typically castles kingside", "The kingside knight usually
develops to f3", "A common pawn move is d4") + arrows for the top 7.

### 5.5 SRS + practice (pure `PracticeEngine`)
- One `srs_card` per my enabled move; new cards due now.
- FSRS rating: correct first try → Good; after a wrong attempt or hint level 1 → Hard; revealed or ≥2 wrong → Again.
- Queue: due cards ordered by incidence desc, capped at `dailyGoal − practicedToday` (button "practice all due").
  Repertoire filter optional (home = all).
- **Individual moves**: for next due card, path = highest-incidence route from start; auto-play the path (fast
  animation), prompt for the card's move. After correct, continue down the line while the next own move is due
  (opponent reply chosen weighted by P(m) among walked replies leading to due cards).
- **Complete lines (every time)**: pick a leaf line with ≥1 due card; every own move from move 1 is prompted and graded.
  **Once per session**: own moves already answered correctly this session are auto-played.
- Wrong: client animates + undoes after 500 ms; card flagged failed → appended to queue end; session not done until
  re-answered. Alternatives at a position: any saved move accepted, graded on its own card.
- **Mastery %** = Σ incidence × retrievability / Σ incidence (unreviewed = 0).
- Summary: practiced, correct %, mastery %, next due (min due_at); update daily_activity → streak.
- Session state persisted in `practice_session.state_json` (survives reload).

### 5.6 Rating band
Lichess-equivalent rating: lichess = r; chess.com → +150 (<1500: +200, >2000: +100); FIDE → +250; USCF → +200.
Explorer `ratings` = the two buckets around it from `0,1000,1200,1400,1600,1800,2000,2200,2500`; speeds from time
control (`blitz` → `blitz,rapid`, `rapid` → `rapid,classical`, `bullet` → `bullet,blitz`).

### 5.7 Explorer client
`GET explorer.lichess.ovh/lichess?variant=standard&fen=…&speeds=…&ratings=…&moves=30&topGames=0&recentGames=0`
(Bearer token), `/masters?fen=…&moves=30&topGames=8` (top games feed model games). Rate limiter: 1 in flight,
≥ 300 ms spacing, 429 → pause 60 s. Cache forever (explicit refresh). Offline → cached or empty.

### 5.8 Game review (v2)
- Sync: Lichess `GET lichess.org/api/games/user/{u}?max=100&opening=false&pgnInJson=true` (ndjson, token);
  Chess.com `GET api.chess.com/pub/player/{u}/games/archives` → last 3 archives. Store new games only.
- Per game: repertoire for my side; walk plies; first ply where (my turn and my move ∉ saved moves while a saved move
  exists) → `mine` deviation (expected move recorded, card set due now); (opponent move not walked and incidence ≥
  threshold) → `opponent` gap; (left repertoire after it ended) → `none`.
- Screens: "Correct your opening mistakes" list → click = board at deviation with expected move, "Practice these";
  gaps list → "Add a response" opens builder at that line; Performance by opening: group by deepest repertoire node
  with ≥ 5 games (or opening name), W/D/L + score.

### 5.9 PGN
Import (PGN text/file, Lichess study URL → `lichess.org/api/study/{id}.pgn`): all games + nested variations; my side
→ `mine=1`, other → `mine=0`; comments → notes; conflicts kept as alternatives, report counts. Export: DFS, main line
by incidence, variations in parentheses, notes as comments.

---

## 6. HTTP API (Hono RPC, all under `/api`)
```
GET/PATCH  /settings
GET/POST   /repertoires                 PATCH/DELETE /repertoires/:id
GET        /repertoires/:id/overview    {coverage, mastery, savedCount, dueCount, nextDueAt, biggestGap, stats, updating}
GET        /positions/report?repertoireId=&line=uci,uci  PositionReport (5.1)   [positions.ts, A2]
POST       /repertoires/:id/moves       {line: uci[]}  → saves walked opponent moves + final move
DELETE     /repertoires/:id/moves       {epd, uci}     PATCH /repertoires/:id/moves {epd, uci, disabled}
PUT        /repertoires/:id/notes       {epd, uci, text}
GET        /repertoires/:id/gaps?limit=
POST       /repertoires/:id/autofill    {gapEpd?, weights}   DELETE /repertoires/:id/autofill
POST       /repertoires/:id/trim        {dryRun}
GET        /repertoires/:id/tree        nested nodes {san, uci, epd, mine, incidence, mastery, children}
POST       /repertoires/:id/import      {pgn} | {studyUrl}     GET /repertoires/:id/export (text/plain PGN)
GET        /positions/plans?line=&side= GET /positions/model-games?line=  GET /positions/model-games/:id (PGN)
GET        /positions/evaluation?line=  (poll target while evals are pending)
POST       /practice/sessions           {repertoireId?, mode?, all?}  → PracticeStep
POST       /practice/sessions/:id/answers {uci} → PracticeStep  POST /practice/sessions/:id/hint → Hint
GET        /practice/sessions/:id       current step   GET /practice/overview (home counters, streak)
POST       /practice/reset              (reset all learning)
POST       /games/sync                  GET /games/review   GET /games/performance
GET        /games/ratings?source=chesscom|lichess      (onboarding rating detection)
POST       /repertoires/:id/import-games {source, minGames}   (build repertoire from own games)
```
`PracticeStep = {sessionId, status:'prompt'|'done', line: uci[] (moves to show), expectedSide, due, correct, wrong,
lastResult?: 'correct'|'wrong', summary?}` — expected move never sent until hint level 2.

---

## 7. Screens
1. **Onboarding** (when `settings.onboarded=false`): rating/platform/time control → "add your first move" (builder in
   guided mode) → first practice → usernames (optional) → home.
2. **Home**: repertoire cards (side icon, coverage bar, mastered %, due), big "Practice N due" button with daily goal
   ring + streak, "Review your games" card (mistakes count), Add new.
3. **Repertoire overview**: as 1.3 + tabs Build / Browse / Settings.
4. **Builder**: breadcrumb + coverage; board (oriented to my side) with eval bar, last move, arrows; under board opening
   name, move list (click/←/→), Plans toggle, Analyze link (lichess analysis); panel: candidates table (stats toggle,
   W/D/L bar, badges, show more), my saved moves (Remove/Disable/Add alternative), notes, "Go to biggest gap",
   "Autofill this gap" (6-point allocator). Board move = choose. Opponent turn → auto-play most common reply after
   300 ms (click another reply to override).
5. **Practice**: counters, prompt, `N. ＿`, hint (2 levels), wrong animation, end screen with mastery bar.
6. **Browse**: collapsible tree with incidence %, mastery dots, gap markers; click → builder at that line.
7. **Games**: sync button, mistakes list, gaps list, performance table; **Model games** drawer in builder.
8. **Settings**: rating, coverage depth presets, practice mode/goal/pause, sound, usernames, reset learning,
   engine status.

---

## 8. Execution plan (subagents in git worktrees)

**WP0 (coordinator, sequential)**: `git init`; pnpm workspace; tsconfig strict (+`noUncheckedIndexedAccess`), eslint,
prettier, vitest; `packages/domain` with **all shared schemas** of §3.1/§6 DTOs; server skeleton: database +
migrations (§4), test-database, clock, ids, transactor, rate limiter, `app.ts` composing every router file as a stub
(501), port interfaces (`ExplorerClient`, `Evaluator`, `OpeningBook`, `GameSource`) with fakes; web skeleton: Vite,
router with every screen as placeholder, layout/theme, typed hono client; `pnpm dev`, `pnpm check` green; commit.

Then each WP runs in its own worktree, owns only its files, keeps `pnpm check` green, commits with conventional
commits (no Claude attribution), and reports contract changes instead of editing shared schemas silently.

| WP | Owns | Depends | Done when |
|---|---|---|---|
| **A1 Chess + PGN** | `packages/domain/src/chess/*`, server `domain/pgn/*`, `services/pgn-*`, `http/imports.ts` | WP0 | EPD normalisation (ep/castling/transposition tests), line helpers, PGN import w/ variations + comments + study URL, export, round-trip property test |
| **A2 Explorer + openings + evals** | `infrastructure/repositories/lichess-explorer-client.ts`, `cloud-eval-evaluator.ts`, `tsv-opening-book.ts`, `domain/explorer/*`, `services/position-reporter.ts`, `plans`, `http/positions.ts` + position route | WP0 | 5.1, 5.4, 5.6, 5.7; client tests vs local fake server; cache + rate limit + 429; recorded fixtures checked in for other WPs |
| **A3 Repertoire + coverage + autofill** | `domain/repertoire/*`, `services/repertoire-*`, `coverage-calculator`, `autofill-*`, `trimmer`, `http/repertoires.ts` (except position) | WP0 | CRUD, moves, notes, gaps, coverage golden test (~3%), autofill/remove/trim, stats, tree; acceptance tests with fake explorer |
| **A4 SRS + practice** | `domain/practice/*`, `services/practice-*`, `http/practice.ts`, srs repos | WP0 | 5.5 all modes, re-queue, hints, mastery, streak/daily; deterministic scripted-session tests |
| **A5 Web shell + board** | `apps/web/src/app/*`, `apps/web/src/board/*` | WP0 | chessground wrapper (drag, dests, arrows, orientation, animation, wrong-move undo), eval bar via stockfish worker, move list + keyboard nav, sounds, theme tokens, demo route |
| **A6 Games + model games** | `domain/games/*`, `services/game-*`, `lichess-game-source.ts`, `chesscom-game-source.ts`, `http/games.ts`, model-games route | WP0 | 5.8 sync + deviation + performance; model games from masters topGames + PGN fetch; tests with fake sources |
| **B1 Web: onboarding, home, overview, builder, browse, settings** | `apps/web/src/screens/{onboarding,home,repertoire,builder,browse,settings}` | A5 merged | screens wired to API, optimistic saves, streaming stats/evals |
| **B2 Web: practice, games, model games, import/export** | `apps/web/src/screens/{practice,games,model-games,import}` | A5 merged | practice UX incl. animations + end screen, games review, import dialog |
| **C Integration** (coordinator) | everything | A*, B* | merge, real wiring in `main.ts`, Playwright smoke (§9), UX polish pass in the browser |

Batch A = 6 parallel agents; batch B = 2 parallel agents (start once A5 merged; API mocked against WP0 schemas if
A1–A4/A6 not merged yet); C sequential.

---

## 9. Acceptance checklist
- [ ] First run: rating 1500 Lichess → add 1.e4, auto 1…e5, add 2.Nf3, auto 2…Nc6, add 3.Bc4 — stats + evals shown.
- [ ] White coverage ≈ 3% (±2pp) for the onboarding line; biggest gap = 1…c5.
- [ ] Autofill this gap (2/2/2) fills the Sicilian; "Remove autofilled moves" reverts.
- [ ] Practice: due counter, ✓/✗, wrong move undone + re-asked at end, hint → name → arrow, end screen with mastery
      and next due; reload mid-session resumes.
- [ ] Black repertoire works the same with board flipped (vs 1.e4 and 1.d4).
- [ ] Import a Lichess study with variations; export → re-import gives the same tree.
- [ ] Sync my Lichess games → mistakes + gaps listed; "Practice these" drills them; performance table.
- [ ] Model games list + viewer at a builder position.
- [ ] Restart server → everything persists; offline → cached stats still render.

## 10. Risks
- Explorer rate limit makes first coverage/autofill of a big repertoire slow → cache, background, progress UI.
- Cloud eval misses rare positions → eval shown as "—" server-side; live wasm eval still on the board.
- chessground/chessops are GPL-3: fine for personal local use.
- Token lives only in `.env.local` (gitignored); revoke after the build.
