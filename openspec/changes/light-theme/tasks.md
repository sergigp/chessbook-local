# Tasks

## Walking skeleton

- [x] Create every type and signature of design.md `## Types & Signatures`: `Theme` in
  `packages/domain/src/settings/theme.ts`, `theme: Theme` in `Settings` with `theme: 'dark'` in `DEFAULT_SETTINGS`;
  `applyTheme` (no-op body), `otherTheme` (returns its argument), `ThemeToggle` (renders a button named
  "Switch to light theme", calls nothing) rendered by `AppLayout` after the main nav; the `:root[data-theme='light']`
  palette in `theme.css`; `test-support/setup.ts` removing `data-theme` after each test; `theme: 'dark'` in the smoke
  `reset()` patch. Done when `pnpm check` passes with no new test.

## Behaviour

- [x] `should update the theme` (`apps/server/src/application/http/settings.test.ts`): PATCH `{"theme":"light"}` is
  stored and returned.
- [x] `should fail to update with an unknown theme` (`settings.test.ts`): PATCH `{"theme":"sepia"}` → 400 with the
  Zod enum message, over an unmigrated database.
- [x] `should fill a missing theme with the dark default` (`apps/server/src/domain/settings/stored-settings.test.ts`):
  settings stored before the change read as `dark`.
- [x] `should show the dark theme while settings load` (`apps/web/src/app.test.tsx`): `AppLayout` applies
  `settings.theme` through `applyTheme` (sets `data-theme` on `<html>`) and `ThemeToggle` is named after the other
  theme.
- [x] `should show the saved light theme` (`app.test.tsx`): a stored `light` theme is applied and the toggle reads
  "Switch to dark theme".
- [x] `should switch the theme from the top bar` (`app.test.tsx`): the toggle calls `onToggle(otherTheme(theme))`
  and `AppLayout` saves `{ theme }` through `useUpdateSettings` (optimistic).
- [x] `should return the other theme` (`apps/web/src/lib/other-theme.test.ts`): `otherTheme` swaps `dark` and
  `light`.
- [x] `should restore the theme if saving it fails` (`app.test.tsx`): the mutation's `onError` shows the error
  message in a danger toast; the rollback re-applies the previous theme.

## End to end

- [x] `should keep the theme chosen in the top bar across a reload` (`smoke-tests/specs/settings.spec.ts`): toggle,
  wait for the saved `theme`, reload, still light. `pnpm smoke settings` passes.

## Verification

- [x] Run every suite, build and lint: `scripts/run-tests.sh --all`, `scripts/run-tests.sh --coverage --e2e`,
  `scripts/run-tests.sh --lint`, `pnpm build`; all green.
- [x] Against the real app run isolated as in `CLAUDE.md` ("Running the real app isolated"), with a headless
  browser: open `/` and `/repertoires/<id>/build` (a repertoire created through the API) in the dark theme, click
  "Switch to light theme", and assert `getComputedStyle(document.body).backgroundColor` is `rgb(246, 246, 248)`
  after and `rgb(21, 21, 23)` before; take a screenshot of both screens in each theme and confirm by looking at
  them that text, borders, badges, bars and the board stay readable on light surfaces, tuning the light tokens in
  `theme.css` where they do not.
- [x] Same app: `PATCH /api/settings {"theme":"sepia"}` answers 400 and `GET /api/settings` still returns
  `theme` `light`.
