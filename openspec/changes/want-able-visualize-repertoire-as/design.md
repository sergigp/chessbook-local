# Design

## Review

- One `/tree` screen with a picker that replaces browse (Q1 a), not two tree screens; `/repertoires/:id/browse` redirects.
- Tree beside a read-only board of the selected move (Q2 b), not a graphical diagram: no new dependency.
- No undo for multi-move trims, the dialog says so; single-move trims keep Undo (Q3 a), not server-side branch undo.
- Dialog offers "Trim" and "Trim and rebuild" (Q4 a); selection lives in the URL (`?line=`), not local state, so a trim can move it to the parent.
- Tree moves become selecting buttons, not builder links; "Open in builder" on the selection replaces the link.
- New types: `TreeOptions`, `BranchTrim`, `TrimCopy`, `TrimFollowUp`, `TrimBranchDialogProps`, `SelectFieldProps`, hook `useRemoveBranch`; `TreeBranch` props change.
- Storage, schema, public API: none (existing `DELETE /api/repertoires/:id/moves`, `POST …/moves/restore`); out of scope: diagram, branch undo, disabling instead of deleting.
- Assumptions: any saved move can be trimmed (own or opponent's); the dialog's count is "up to" (transpositions may keep some); "Tree" sits between Practice and My games; an unknown `repertoire` param falls back to the first.
- Risks: a big trim deletes practice history for good; `web-shell` Top bar is also modified by unarchived `like-being-able-set-up` (this delta includes its "My games"), archive that first.
- Check: the test names in ## Test Plan are the behaviour contract; review those and the verification report, not the prose below.

## Diagrams

Colours: green = new, yellow = changed, red = removed, plain = unchanged.

```mermaid
---
title: Trim a branch from the tree screen
---
sequenceDiagram
  actor User
  participant Screen as TreeScreen
  participant Dialog as TrimBranchDialog
  participant Hook as useRemoveBranch
  participant API as DELETE /api/repertoires/:id/moves
  User->>Screen: click "Trim branch…"
  Screen->>Screen: branchTrim(tree, line)
  Screen->>Dialog: trim
  User->>Dialog: "Trim" | "Trim and rebuild"
  Dialog->>Screen: onTrim(followUp)
  Screen->>Hook: mutate({ epd, uci })
  Hook->>API: { epd, uci }
  alt success
    API-->>Hook: { removed, undoToken? }
    Hook->>Hook: invalidate repertoire, list, practice overview
    Screen->>User: toast removedMovesMessage(san, removed) [+ Undo when undoToken]
    alt followUp = stay
      Screen->>Screen: navigate(routes.tree({ repertoireId, line: parent }), replace)
    else followUp = rebuild
      Screen->>Screen: navigate(routes.build(repertoireId, parent))
    end
  else failure
    API-->>Hook: { error }
    Screen->>User: danger toast with the error, dialog closed, tree unchanged
  end
```

## Types & Signatures

```ts
// apps/web/src/routes.ts
export const paths = { /* … */ tree: '/tree' } as const;

/** Repertoire and selected move of the tree screen in its URL. */
export interface TreeOptions {
  readonly repertoireId?: string | undefined;
  readonly line?: Line | undefined;
}

export const routes = {
  /* … */
  /** `/tree?repertoire=r1&line=e2e4,c7c5`, unset options omitted */
  tree: (options?: TreeOptions) => string,
};
```

```ts
// apps/web/src/screens/tree-screen.tsx
/** `/tree?repertoire=&line=`: a repertoire's move tree beside the board of the selected move, with trim. */
export function TreeScreen(): JSX.Element;
```

```ts
// apps/web/src/screens/browse-redirect-screen.tsx
/** `/repertoires/:id/browse`: replaces the URL with `routes.tree({ repertoireId: id })`. */
export function BrowseRedirectScreen(): JSX.Element;
```

Removed: `apps/web/src/screens/browse-screen.tsx`, `browse-screen.module.css`, `browse-screen.test.tsx` (its tests
move to `tree-screen.test.tsx`).

```ts
// apps/web/src/components/browse/tree-branch.tsx
interface BranchProps {
  readonly nodes: readonly TreeNode[];
  readonly path: readonly Uci[];
  readonly indent: number;
  /** `lineKey` of the selected move; that move button gets `aria-current="true"` */
  readonly selected?: string | undefined;
  /** a move button was clicked: its line from the start position */
  readonly onSelect: (line: Uci[]) => void;
  readonly expansion?: TreeExpansion | undefined;
}
export function TreeBranch(props: BranchProps): JSX.Element[];
```

```ts
// apps/web/src/components/browse/trim-branch-dialog.tsx
export type TrimFollowUp = 'stay' | 'rebuild';

export interface TrimBranchDialogProps {
  /** open while defined */
  readonly trim: BranchTrim | undefined;
  /** the removal is running: buttons disabled */
  readonly pending: boolean;
  readonly onCancel: () => void;
  readonly onTrim: (followUp: TrimFollowUp) => void;
}

/** Confirmation with "Cancel", "Trim and rebuild" and "Trim" (danger); copy from `trimConfirmCopy`. */
export function TrimBranchDialog(props: TrimBranchDialogProps): JSX.Element | null;
```

```ts
// apps/web/src/components/ui/select-field.tsx
export interface SelectOption {
  readonly id: string;
  readonly label: string;
}

export interface SelectFieldProps {
  /** visible label, also the accessible name */
  readonly label: string;
  readonly value: string;
  readonly options: readonly SelectOption[];
  readonly onChange: (id: string) => void;
}

/** Labelled native `<select>` styled with `fields.module.css` tokens. */
export function SelectField(props: SelectFieldProps): JSX.Element;
```

```ts
// apps/web/src/lib/branch-trim.ts
/** What trimming the move at `line` removes, as the confirmation and the request need it. */
export interface BranchTrim {
  /** the move to remove: the position it is played from (`epdAfterLine(parent)`) and its UCI */
  readonly move: { readonly epd: Epd; readonly uci: Uci };
  /** the line before the trimmed move: selected after "Trim", opened by "Trim and rebuild" */
  readonly parent: readonly Uci[];
  /** `1…c5` */
  readonly label: string;
  /** `c5`, for the success toast */
  readonly san: string;
  /** moves saved below it in the tree (an upper bound: transpositions may keep some) */
  readonly following: number;
}

export interface TrimCopy {
  readonly title: string;
  readonly description: string;
}

/** Undefined when `line` is empty or not a path of the tree. */
export function branchTrim(roots: readonly TreeNode[], line: readonly Uci[]): BranchTrim | undefined;

/**
 * Title "Trim 1…c5?"; description "Removes 1…c5 and up to 3 moves after it, with their practice history. This cannot
 * be undone." or, with nothing after it, "Removes 1…c5 and its practice history."
 */
export function trimConfirmCopy(trim: BranchTrim): TrimCopy;
```

```ts
// apps/web/src/lib/repertoire-list.ts
/** The repertoire named by `id`, else the first one (list already White first); undefined for an empty list. */
export function treeRepertoire<T extends { readonly id: string }>(repertoires: readonly T[], id: string | undefined): T | undefined;
```

```ts
// apps/web/src/queries/repertoires.ts
/** The repertoire tree; disabled while `id` is empty. */
export function useRepertoireTree(id: string); // gains `enabled: id !== ''`

/** Removes a saved move and every move only reachable through it; invalidates the repertoire's queries when settled. */
export function useRemoveBranch(id: string): UseMutationResult<RemoveMoveResponse, Error, MoveRef>;
```

## Call Stack

Open the tree (`/tree?repertoire=<id>&line=<uci,…>`):
1. `AppLayout` NavLink "Tree" → `routes.tree()`; `appRoutes` `{ path: paths.tree, element: <TreeScreen /> }`.
2. `TreeScreen` reads `useSearchParams()`: `repertoire`, `line` → `parseLineParam(line)`.
3. `useRepertoires()` → `treeRepertoire(data, repertoireParam)` → `selected` (none: `EmptyState` "No repertoires yet",
   "Back to home").
4. `useRepertoireTree(selected.id)` → `countTree`, `filterTree(tree, filter)` as before; `branchTrim(tree, line)` →
   `trim` (undefined: no valid selection).
5. Render `Breadcrumb [{ Home, routes.home() }, { Tree }]`, `BoardLayout`: `board` = `Chessboard epd={trim ?
   epdAfterLine(line) : epdAfterLine([])} orientation={selected.side} movableColor="none" lastMove={trim ? line.at(-1) :
   undefined}`; `panel` = `SidePanel` titled "Repertoire tree" with `SelectField label="Repertoire"`, the Show
   `Segmented`, `TreeLegend`, the tree (`TreeBranch selected={lineKey(line)} onSelect=…`, keyed by repertoire id so
   expansion resets) and a footer: with `trim`, its label, `Link` "Open in builder" → `routes.build(id, line)` and
   `Button` "Trim branch…"; without, "Select a move to see its position and trim it."

Select / switch:
- `TreeBranch onSelect(line)` → `navigate(routes.tree({ repertoireId, line }), { replace: true })`.
- `SelectField onChange(id)` → `navigate(routes.tree({ repertoireId: id }))`.

Trim:
1. "Trim branch…" → local state `confirming = true` → `TrimBranchDialog trim={confirming ? trim : undefined}`.
2. `onTrim(followUp)` → `useRemoveBranch(id).mutate(trim.move, …)` → `removeMove(id, move)` →
   `DELETE /api/repertoires/:id/moves { epd, uci }`; `onSettled` → `useInvalidateRepertoire()(id)`.
3. `onSuccess({ removed, undoToken })` → close dialog; `toast.show(removedMovesMessage(trim.san, removed), { tone:
   'success', duration: 6000, action: undoToken ? { label: 'Undo', onClick: () => useRestoreMove(id).mutate(undoToken,
   { onError: toast danger }) } : undefined })`; then `stay` → `navigate(routes.tree({ repertoireId, line:
   trim.parent }), { replace: true })`, `rebuild` → `navigate(routes.build(id, trim.parent))`.
4. `onError(error)` → close dialog, `toast.show(error.message, { tone: 'danger' })`.

Old URL and Browse tab:
- `appRoutes` `{ path: paths.browse, element: <BrowseRedirectScreen /> }` → `useParams().id` →
  `<Navigate replace to={routes.tree({ repertoireId: id })} />`.
- `RepertoireScreen.openTab('browse')` → `routes.tree({ repertoireId: id })`.

## Test Plan

1. Through the entry point (component tests)
   - `apps/web/src/app.test.tsx` › `it('should open the tree from the top bar')`: the Main nav lists Practice, Tree, My
     games, Settings; clicking Tree goes to `/tree`, the link has `aria-current="page"`, the breadcrumb reads Home › Tree.
     `it('should open my games from the top bar')` expects the four links.
   - `apps/web/src/app.test.tsx` › `it('should redirect the old browse URL to the tree')`: `renderApp(routes.browse(id))`
     ends at `routes.tree({ repertoireId: id })` and shows that repertoire's tree.
   - `apps/web/src/screens/tree-screen.test.tsx` › `it('should show the first White repertoire when none is chosen')`:
     Black and White seeded; `/tree` shows the White one's rows and the Repertoire select has it selected.
   - `… › it('should switch repertoire from the picker')`: picking the Black repertoire sets `?repertoire=<black id>`,
     shows its rows, no move is current.
   - `… › it('should fall back to the first repertoire if the chosen one is gone')`: `?repertoire=nope` shows the
     first repertoire's tree.
   - `… › it('should say there are no repertoires')`: empty list shows "No repertoires yet"; "Back to home" goes home.
   - `… › it('should invite to start building an empty repertoire')` (moved from browse).
   - `… › it('should show the saved lines as a tree')` (moved, was `…whose moves open the builder`): rows
     `['1.e4', '1…e5', '1…c5']`, breadcrumb Home › Tree.
   - `… › it('should collapse and expand a fork')`, `it('should keep every fork open while a filter is on')`,
     `it('should filter the tree to the due moves')` (moved, unchanged asserts).
   - `… › it('should say the repertoire could not be loaded instead of showing it empty')`,
     `it('should load the tree again after a failure')` (moved).
   - `… › it('should select a move and show its position')`: click `1…c5` → URL `line=e2e4,c7c5`, the button has
     `aria-current="true"`, "Open in builder" href is `routes.build(id, [e2e4, c7c5])`; with no selection the panel
     says "Select a move to see its position and trim it." (board appearance is a Verification check).
   - `… › it('should ignore a selected line that is not in the tree')`: `?line=d2d4` shows the hint and no current move.
   - `… › it('should trim a branch and select its parent')`: `1.e4 e5 2.Nf3` + `1.e4 c5 2.Nc3`; select `1…c5`, "Trim
     branch…", dialog "Trim 1…c5?" with "up to 1 move after it" and "This cannot be undone."; "Trim" sends `DELETE
     /api/repertoires/:id/moves` with body `{ epd: <after 1.e4>, uci: 'c7c5' }`; toast "Removed c5 and 1 move after
     it" without Undo; the tree is the single row `1.e4 e5 2.Nf3` with `1.e4` current; exported PGN has no `c5`.
   - `… › it('should trim and open the builder before the trimmed move')`: "Trim and rebuild" ends at
     `routes.build(id, [e2e4])`.
   - `… › it('should undo a single-move trim')`: trim `2.Nf3` (nothing after) → dialog has no "cannot be undone";
     toast "Removed Nf3" with Undo; clicking Undo sends `POST …/moves/restore` and `2.Nf3` is back in the tree.
   - `… › it('should keep the branch if trimming is cancelled')`: Cancel sends no DELETE, the move stays selected.
   - `… › it('should fail to trim if the server refuses')`: `failRoute` DELETE 500 `{ error: 'database is locked' }` →
     danger toast "database is locked", dialog closed, `1…c5` still in the tree.
   - `apps/web/src/screens/repertoire-screen.test.tsx` › `it('should open the other sections from the tabs')`: Browse
     tab goes to `routes.tree({ repertoireId: id })` (path `/tree`, search `?repertoire=<id>`).
2. Below the entry point (logic tests)
   - `apps/web/src/routes.test.ts` › `it('should build the tree URL with its options')`: `routes.tree()` → `/tree`;
     `{ repertoireId: 'r1', line: [e2e4, c7c5] }` → `/tree?repertoire=r1&line=e2e4,c7c5`; empty line omitted.
   - `apps/web/src/lib/branch-trim.test.ts` › `it('should describe the move at a line')`: whole `BranchTrim` for a
     Black move with descendants (epd after the parent line, parent, `1…c5`, `c5`, following count).
   - `… › it('should count every move below it')`: a fork below counts all descendants.
   - `… › it('should skip a line that is not in the tree')`: empty line and unknown line → undefined.
   - `… › it('should word the confirmation by what follows')`: both `TrimCopy` variants ("1 move"/"3 moves").
   - `apps/web/src/lib/repertoire-list.test.ts` › `it('should pick the chosen repertoire or the first')`: known id,
     unknown id, undefined id, empty list.
3. End to end
   - `smoke-tests/specs/tree.spec.ts` › `should trim a branch from the tree and rebuild it`: import
     `1. e4 e5 2. Nf3 (2. Nc3) *` into a new White repertoire via the API; click the top-bar "Tree" link; pick the
     repertoire in "Repertoire"; select `2.Nc3`; "Trim branch…" → "Trim and rebuild"; the builder URL ends with
     `line=e2e4,e7e5`; drag `f1`→`c4`; click "Tree" again and pick the repertoire: the tree has `2.Nf3` and `2.Bc4`
     buttons and no `2.Nc3`.
   - `smoke-tests/specs/builder.spec.ts` and `import.spec.ts`: after the Browse tab, the tree's moves are found as
     buttons, not links.
