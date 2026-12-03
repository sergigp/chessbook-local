# Design

## Review

- Scope is the label only, as answered (scope question, option b): no games list, no game viewer, no engine analysis.
- Rename "Games" to "My games" in the top bar, not a new `/my-games` route: `/games` and `routes.games()` stay.
- The games screen breadcrumb also becomes "My games", not "Games", so the active link and the crumb agree.
- No "All games" tab: the placement answer (option a) only applied to a games list, which was not chosen.
- Public types and ports: none new or changed.
- Storage, schema, public API: none.
- Out of scope: Chess.com username setting (already in Settings › Online accounts), games list, replay, analysis.
- Assumption: the breadcrumb rename (not asked; it follows from the nav label).
- Risk: other tests or smoke specs that find the link by the name "Games" break; all known ones are updated here.
- Check: the test names in ## Test Plan are the behaviour contract; review those and the verification report, not the prose below.

## Test Plan

1. Through the entry point (component tests)
   - `apps/web/src/app.test.tsx` › `it('should open my games from the top bar')`: on a seeded onboarded app at home,
     clicking the Main nav link "My games" goes to `routes.games()`, the link has `aria-current="page"` and the
     Breadcrumb navigation shows "My games" as the current page. The existing
     `it('should open each section from the top bar and mark it active')` clicks "My games" instead of "Games".
2. End to end
   - `smoke-tests/specs/games.spec.ts` › `should sync games from Lichess and Chess.com and review an opening mistake`:
     the step that opens the games screen clicks the Main nav link "My games" instead of "Games".
