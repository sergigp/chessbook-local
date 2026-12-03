# Tasks

## Behaviour

- [ ] `apps/web/src/app.test.tsx` › `it('should open my games from the top bar')`: rename the Main nav link to "My games" in `apps/web/src/components/app-layout.tsx` (and its doc comment) and the games screen breadcrumb to "My games" in `apps/web/src/screens/games-screen.tsx`; update `it('should open each section from the top bar and mark it active')` to click "My games"; `pnpm check` green.

## End to end

- [ ] `smoke-tests/specs/games.spec.ts` › `should sync games from Lichess and Chess.com and review an opening mistake`: click the Main nav link "My games" instead of "Games"; `pnpm smoke games` passes.

## Verification

- [ ] Run `pnpm build`, `scripts/run-tests.sh --lint` and `scripts/run-tests.sh --coverage --e2e`; all green.
- [ ] Run the real app isolated (CLAUDE.md "Running the real app isolated"), `PATCH /api/settings {"onboarded":true}`, open `/` in a headless browser: the Main navigation lists "Practice", "My games", "Settings" and no "Games"; click "My games": URL is `/games`, the link has `aria-current="page"`, the Breadcrumb navigation reads "Home › My games". Stop the app and remove its temp dir.
