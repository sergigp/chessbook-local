# Proposal

## Why

The repertoire tree is buried in the repertoire overview and is read-only: to reshape a repertoire the user must find
each move in the builder and remove it there, one position at a time, and does not know how. A tree section in the top
bar where any branch can be trimmed and rebuilt makes that direct.

## What Changes

- New top-bar link "Tree" (between Practice and My games) opening `/tree`, with a repertoire picker
  (`?repertoire=<id>`, default: the first White repertoire).
- The tree screen shows the existing collapsible tree (filters, legend, markers kept) beside a read-only board showing
  the position after the selected move (`?line=<uci,…>`); clicking a move selects it instead of opening the builder.
- For the selected move: "Open in builder" and "Trim branch…". The confirmation names the move and how many saved moves
  follow it, and offers "Trim" (stay on the tree) and "Trim and rebuild" (open the builder at the position before the
  trimmed move). A single-move trim keeps the Undo toast; a multi-move trim has no undo and the dialog says so.
- **BREAKING (URL only)**: `/repertoires/:id/browse` redirects to `/tree?repertoire=<id>`; the repertoire screen's
  Browse tab opens `/tree?repertoire=<id>`. No server or API change.

## Capabilities

### New Capabilities

### Modified Capabilities
- `repertoire-management`: the browse tree moves to `/tree` with a repertoire picker, move selection with a board, and
  branch trim / trim-and-rebuild.
- `web-shell`: route table gains `/tree` (browse becomes a redirect); top bar gains the "Tree" link.

## Impact

- `apps/web`: routes, app routes, top bar, new tree screen (replaces the browse screen), tree branch component,
  repertoire screen Browse tab, a mutation hook for removing a branch, pure helpers for selection / trim copy, a select
  primitive.
- `smoke-tests`: builder spec reaches the tree through the new screen; a new tree spec trims and rebuilds a branch.
- Server, API, storage, `packages/domain`: unchanged (uses `GET /api/repertoires`, `GET /api/repertoires/:id/tree`,
  `DELETE /api/repertoires/:id/moves`, `POST /api/repertoires/:id/moves/restore`).

```mermaid
---
title: Web modules this change touches (green = new, yellow = changed, red = removed, plain = unchanged callers)
---
flowchart LR
  subgraph shell[Shell]
    routes[routes.ts]:::changed
    appRoutes[app-routes.tsx]:::changed
    layout[app-layout.tsx]:::changed
  end
  subgraph screens[Screens]
    tree[tree-screen.tsx]:::new
    browse[browse-screen.tsx]:::removed
    redirect[browse-redirect-screen.tsx]:::new
    repertoire[repertoire-screen.tsx]:::changed
    builder[builder-screen.tsx]
  end
  subgraph components[Components]
    branch[browse/tree-branch.tsx]:::changed
    select[ui/select-field.tsx]:::new
  end
  subgraph data[Queries and lib]
    queries[queries/repertoires.ts]:::changed
    trim[lib/branch-trim.ts]:::new
    list[lib/repertoire-list.ts]:::changed
  end
  layout --> tree
  appRoutes --> tree
  appRoutes --> redirect
  repertoire --> tree
  tree --> branch
  tree --> select
  tree --> queries
  tree --> trim
  tree --> list
  tree --> builder
  classDef new fill:#d4f5d4,stroke:#2e7d32
  classDef changed fill:#fff1c2,stroke:#b58900
  classDef removed fill:#f8d4d4,stroke:#c62828,stroke-dasharray:4
```

## Evidence

Screenshots of `/tree` with a selected move and its board, of the trim confirmation dialog, and of the builder opened
by "Trim and rebuild" at the position before the trimmed move.

## Manual checks for the reviewer

- Visual judgement of the tree beside the board on a wide and a narrow (< 900 px) window.
