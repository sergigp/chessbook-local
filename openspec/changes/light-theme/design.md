# Design

## Review

- `theme` is one more field of the existing settings record (`PATCH /api/settings`), not a new endpoint or table.
- Two values, `dark` | `light`, default `dark`; no "follow the OS" option, as the brief asks for a switch between two.
- The palette switches by a `data-theme` attribute on `<html>` overriding the colour tokens of `theme.css`, not a
  second stylesheet or class names in components.
- The server is the only store; no `localStorage` copy for first paint, so a light user sees dark until settings
  load (one local request).
- New types: `Theme` (shared package); changed: `Settings` (`theme` field); new web pieces: `ThemeToggle`,
  `applyTheme`, `otherTheme`.
- Storage: one more row in the key-value `settings` table, no migration; API: `theme` in the settings GET/PATCH body.
- Out of scope: a theme control on the Settings screen, an OS-following theme, light board colours, recolouring
  the hard-coded board arrow and piece-icon colours.
- Assumptions (decided without asking): default `dark`; the toggle is an icon button after the main nav, named by
  its action ("Switch to light theme"); a failed save rolls back and shows an error toast, like the Settings screen.
- Risks: the light palette is a first pass whose contrast needs a reviewer's eye; a brief dark flash on load for
  light users.
- Check: the test names in ## Test Plan are the behaviour contract; review those and the verification report, not
  the prose below.

## Diagrams

Colours: green = new, yellow = changed, red = removed, plain = unchanged.

```mermaid
---
title: Switching the theme from the top bar
---
sequenceDiagram
  actor User
  participant Toggle as ThemeToggle
  participant Layout as AppLayout
  participant Cache as useUpdateSettings
  participant Doc as applyTheme
  participant API as PATCH /api/settings
  User->>Toggle: click
  Toggle->>Layout: onToggle(otherTheme(theme))
  Layout->>Cache: mutate({ theme: next })
  Cache->>Cache: onMutate: cache.theme = next
  Layout->>Doc: applyTheme(next) (effect on settings.theme)
  Cache->>API: updateSettings({ theme: next })
  alt 200
    API-->>Cache: Settings
    Cache->>Cache: setQueryData(Settings)
  else error
    API-->>Cache: { error }
    Cache->>Cache: onError: restore previous
    Layout->>Doc: applyTheme(previous)
    Layout->>User: toast(error.message, danger)
  end
```

## Types & Signatures

```ts
// packages/domain/src/settings/theme.ts
export const Theme = z.enum(['dark', 'light']);
export type Theme = z.infer<typeof Theme>;
```

```ts
// packages/domain/src/settings/settings.ts
export const Settings = z.object({
  // …existing fields
  animation: AnimationSpeed,
  theme: Theme,
  // …
});
export const DEFAULT_SETTINGS: Settings; // gains theme: 'dark'
```

```ts
// apps/web/src/adapters/document-theme.ts
/** Sets `data-theme` on <html>; theme.css switches every colour token on it. */
export function applyTheme(theme: Theme): void;
```

```ts
// apps/web/src/lib/other-theme.ts
export function otherTheme(theme: Theme): Theme;
```

```tsx
// apps/web/src/components/theme-toggle.tsx
export interface ThemeToggleProps {
  readonly theme: Theme;
  /** Called with the theme to switch to. */
  readonly onToggle: (next: Theme) => void;
}
/** Icon button (sun in dark, moon in light) named "Switch to light theme" / "Switch to dark theme". */
export function ThemeToggle(props: ThemeToggleProps): JSX.Element;
```

```tsx
// apps/web/src/components/app-layout.tsx
// AppLayout: useEffect(() => applyTheme(settings.theme), [settings.theme]); renders <ThemeToggle> after <nav>;
// onToggle → useUpdateSettings().mutate({ theme }, { onError: toast danger with error.message }).
```

```css
/* apps/web/src/theme.css — added after :root; dark :root unchanged; board, shape, type and motion tokens unchanged.
   Starting values, tuned by eye during verification. */
:root[data-theme='light'] {
  color-scheme: light;
  --bg: #f6f6f8; --bg-board-column: #eeeef1; --panel: #ffffff; --panel-raised: #f1f1f4; --panel-hover: #e7e7ec;
  --border: #dcdce2; --border-strong: #c3c3cb;
  --text: #1b1b1f; --text-muted: #565662; --text-faint: #8a8a95;
  --accent: #c57c00; --accent-strong: #a86900; /* + every accent/success/danger/info/gem soft, wash, glow,
     border and contrast token re-derived from these hues */
  --success: #2e9a4c; --danger: #cf4239; --info: #2d72cf; --gem: #1c9a8f; --engine-line: #2d72cf;
  --backdrop: rgb(20 20 24 / 40%); --glass: rgb(246 246 248 / 82%);
  --white-bar: #fbfbfc; --draw-bar: #9a9aa3; --black-bar: #1b1b1f;
  --shadow: 0 8px 24px rgb(0 0 0 / 12%); --shadow-pop: 0 16px 48px rgb(0 0 0 / 18%);
}
```

```ts
// apps/web/src/test-support/setup.ts
// afterEach also removes `data-theme` from document.documentElement.
```

```ts
// smoke-tests/helpers/api.ts
// reset(): the settings patch also sends theme: 'dark'.
```

## Call Stack

Load:
1. `AppLayout` → `useSettings()` → `getSettings()` → `GET /api/settings` → `settingsRouter` → `SettingsManager.get()`
   → `settingsOrDefaults(repository.get())` (a stored record without `theme` gets `dark`).
2. `AppLayout` effect on `settings.theme` (the default `dark` while loading) → `applyTheme(theme)` →
   `document.documentElement.dataset.theme = theme`.

Toggle:
1. `ThemeToggle` click → `onToggle(otherTheme(theme))`.
2. `AppLayout` → `useUpdateSettings().mutate({ theme: next }, { onError })` → `onMutate` writes `theme` into the
   cache → effect → `applyTheme(next)`.
3. `updateSettings({ theme })` → `PATCH /api/settings` → `validator('json', SettingsPatch)` (400 on an unknown
   theme) → `toSettingsUpdate` → `SettingsManager.update` → `applySettingsUpdate` → `trx.settings.save` → 200
   `Settings` → `setQueryData`.
4. On error: `onError` restores the previous cache → effect → `applyTheme(previous)`; `toast.show(error.message,
   { tone: 'danger' })`.

## Test Plan

1. Through the entry point
   - `apps/server/src/application/http/settings.test.ts`
     - `should update the theme`: PATCH `{"theme":"light"}` → 200 with `{ ...DEFAULT_SETTINGS, theme: 'light' }`;
       the repository holds the same. (`should return defaults` already asserts `theme: 'dark'` through
       `DEFAULT_SETTINGS`.)
     - `should fail to update with an unknown theme`: PATCH `{"theme":"sepia"}` over an unmigrated database → 400
       with `{ error: 'Invalid request: …' }` carrying Zod's enum message.
   - `apps/web/src/app.test.tsx`
     - `should show the dark theme while settings load`: `GET /api/settings` delayed → `<html data-theme="dark">`
       and a button "Switch to light theme" in the top bar.
     - `should show the saved light theme`: settings seeded with `theme: 'light'` → `<html data-theme="light">` and
       the button reads "Switch to dark theme".
     - `should switch the theme from the top bar`: click "Switch to light theme" → `data-theme` `light`, button
       reads "Switch to dark theme", one `PATCH /api/settings` with body `{ theme: 'light' }`, stored settings have
       `theme: 'light'`.
     - `should restore the theme if saving it fails`: `PATCH /api/settings` failing with 500 `Server error` → click →
       `data-theme` back to `dark`, button "Switch to light theme", a toast "Server error".
3. Below the entry point
   - `apps/server/src/domain/settings/stored-settings.test.ts`
     - `should fill a missing theme with the dark default`: `settingsOrDefaults` of a stored record without `theme`
       → `{ ...stored, theme: 'dark' }` (a pre-change record cannot be seeded through the port, which saves whole
       `Settings`).
   - `apps/web/src/lib/other-theme.test.ts`
     - `should return the other theme`: `dark` → `light`, `light` → `dark`.
4. End to end
   - `smoke-tests/specs/settings.spec.ts`
     - `should keep the theme chosen in the top bar across a reload`: click "Switch to light theme", poll
       `GET /api/settings` until `theme` is `light`, reload → `html` has `data-theme="light"` and the button reads
       "Switch to dark theme".
