# Proposal

## Why

The app only has a dark theme. Users want to switch to a light theme from anywhere, and have the choice remembered
across browsers and reloads, so it is stored on the server with the other settings.

## What Changes

- New setting `theme` (`dark` | `light`, default `dark`), read and patched through the existing `/api/settings`.
- A light palette for every design token that carries colour; the dark palette stays as it is.
- A theme toggle button in the top bar, on every screen, that switches between the two themes and saves the choice
  at once (optimistic, rolled back with an error toast if the save fails).
- The whole app follows the `theme` setting as soon as settings load; until then it shows the dark theme.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `settings-and-onboarding`: the settings record gains `theme` with default `dark`, and only `dark`/`light` are
  accepted.
- `web-shell`: the top bar gains the theme toggle; a new requirement applies the `theme` setting to the whole app.

## Impact

- `packages/domain`: new `Theme` schema, `theme` field in `Settings` and `DEFAULT_SETTINGS` (the patch schema
  follows automatically).
- `apps/server`: no code change beyond the shared schema; settings are stored one row per field, so no migration.
  Settings stored before this change read as `dark` through the existing defaults merge.
- `apps/web`: `theme.css` (light palette), new `ThemeToggle` component, new `adapters/document-theme.ts`, `AppLayout`
  wiring, test setup reset of the document theme.
- `smoke-tests`: `reset()` also resets `theme`; one new spec step for the toggle.
- No new dependencies.

```mermaid
---
title: Modules the light theme touches (green = new, yellow = changed, plain = unchanged caller)
---
flowchart LR
  classDef new fill:#d4f5d4,stroke:#2e7d32
  classDef changed fill:#fff1c2,stroke:#b58900
  classDef removed fill:#f8d4d4,stroke:#c62828,stroke-dasharray:4
  subgraph shared[packages/domain]
    theme[settings/theme.ts]:::new
    settings[settings/settings.ts]:::changed
    patch[settings/settings-patch.ts]
  end
  subgraph server[apps/server]
    router[http/settings.ts]
    manager[services/settings-manager.ts]
  end
  subgraph web[apps/web]
    css[theme.css]:::changed
    layout[components/app-layout.tsx]:::changed
    toggle[components/theme-toggle.tsx]:::new
    adapter[adapters/document-theme.ts]:::new
    queries[queries/settings.ts]
    screen[screens/settings-screen.tsx]
  end
  subgraph smoke[smoke-tests]
    reset[helpers/api.ts]:::changed
  end
  theme --> settings --> patch --> router --> manager
  settings --> queries --> layout
  layout --> toggle
  layout --> adapter --> css
  queries --> screen
```

## Evidence

- Screenshots of the same screen (home and the builder with a board) in the dark and the light theme.
- A short video or GIF of clicking the top-bar toggle and reloading the page, the light theme kept.

## Manual checks for the reviewer

- Visual judgement of the light palette: text contrast, borders, status colours and the board on light surfaces
  across the main screens.
