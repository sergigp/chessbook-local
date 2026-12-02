# Tasks

## 1. Overview

- [x] 1.1 Add optional `ownThreshold` to `RepertoireOverview` and fill it from the repertoire in the overviewer; route test asserting it for an own threshold equal to global and absent otherwise (verify: `vitest run apps/server/src/application/http/repertoires.test.ts`)

## 2. Settings screen

- [x] 2.1 Pass `overview.ownThreshold` as the picker value in `repertoire-settings-panel.tsx`, removing the rounding comparison (verify: `pnpm check` green)

## Workflow follow-up

- Sync specs and archive the change.
