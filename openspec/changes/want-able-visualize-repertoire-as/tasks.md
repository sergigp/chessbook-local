# Tasks

## Walking skeleton

- [x] Create every type and signature of design.md `## Types & Signatures` in the files it names, wired end to end: `paths.tree`/`routes.tree` in `apps/web/src/routes.ts`; `TreeScreen` (rendering the current browse screen's content for the picked repertoire, with `useSearchParams`) and `BrowseRedirectScreen` registered in `apps/web/src/app-routes.tsx` (`paths.tree`, `paths.browse`); "Tree" NavLink between Practice and My games in `apps/web/src/components/app-layout.tsx`; `TreeBranch` with `selected`/`onSelect` and move buttons; `TrimBranchDialog`, `SelectField`, `lib/branch-trim.ts` (`branchTrim` returns `undefined`, `trimConfirmCopy` returns empty strings), `treeRepertoire` in `lib/repertoire-list.ts` (returns the first), `useRemoveBranch` and `enabled` on `useRepertoireTree` in `queries/repertoires.ts`; Browse tab of `repertoire-screen.tsx` to `routes.tree({ repertoireId: id })`. Move `browse-screen.test.tsx` to `tree-screen.test.tsx` (rendering `TreeScreen` at `routes.tree({ repertoireId })`, tree moves found as buttons) and delete `browse-screen.tsx`, `browse-screen.module.css`, `browse-screen.test.tsx`; update the nav list in `app.test.tsx` › `should open my games from the top bar`, the Browse expectation in `repertoire-screen.test.tsx` › `should open the other sections from the tabs`, and the tree assertions (links → buttons) of `smoke-tests/specs/builder.spec.ts` and `import.spec.ts`. Done when `pnpm check` is green; no new behaviour, no new tests.

## Behaviour

- [x] `apps/web/src/app.test.tsx` › `it('should open the tree from the top bar')`: Tree link active, breadcrumb Home › Tree.
- [x] `apps/web/src/app.test.tsx` › `it('should redirect the old browse URL to the tree')`.
- [x] `apps/web/src/routes.test.ts` › `it('should build the tree URL with its options')`.
- [x] `apps/web/src/screens/tree-screen.test.tsx` › `it('should show the first White repertoire when none is chosen')`.
- [x] `apps/web/src/lib/repertoire-list.test.ts` › `it('should pick the chosen repertoire or the first')`.
- [x] `apps/web/src/screens/tree-screen.test.tsx` › `it('should switch repertoire from the picker')`.
- [ ] `apps/web/src/screens/tree-screen.test.tsx` › `it('should fall back to the first repertoire if the chosen one is gone')`.
- [ ] `apps/web/src/screens/tree-screen.test.tsx` › `it('should say there are no repertoires')`.
- [ ] `apps/web/src/screens/tree-screen.test.tsx` › `it('should invite to start building an empty repertoire')` (moved in the skeleton; keep green).
- [ ] `apps/web/src/screens/tree-screen.test.tsx` › `it('should show the saved lines as a tree')`: add the Home › Tree breadcrumb assert.
- [ ] `apps/web/src/screens/tree-screen.test.tsx` › `it('should collapse and expand a fork')` (moved; keep green).
- [ ] `apps/web/src/screens/tree-screen.test.tsx` › `it('should keep every fork open while a filter is on')` (moved; keep green).
- [ ] `apps/web/src/screens/tree-screen.test.tsx` › `it('should filter the tree to the due moves')` (moved; keep green).
- [ ] `apps/web/src/screens/tree-screen.test.tsx` › `it('should say the repertoire could not be loaded instead of showing it empty')` (moved; keep green).
- [ ] `apps/web/src/screens/tree-screen.test.tsx` › `it('should load the tree again after a failure')` (moved; keep green).
- [ ] `apps/web/src/screens/tree-screen.test.tsx` › `it('should select a move and show its position')`.
- [ ] `apps/web/src/lib/branch-trim.test.ts` › `it('should describe the move at a line')`.
- [ ] `apps/web/src/lib/branch-trim.test.ts` › `it('should count every move below it')`.
- [ ] `apps/web/src/lib/branch-trim.test.ts` › `it('should skip a line that is not in the tree')`.
- [ ] `apps/web/src/screens/tree-screen.test.tsx` › `it('should ignore a selected line that is not in the tree')`.
- [ ] `apps/web/src/screens/tree-screen.test.tsx` › `it('should trim a branch and select its parent')`.
- [ ] `apps/web/src/lib/branch-trim.test.ts` › `it('should word the confirmation by what follows')`.
- [ ] `apps/web/src/screens/tree-screen.test.tsx` › `it('should trim and open the builder before the trimmed move')`.
- [ ] `apps/web/src/screens/tree-screen.test.tsx` › `it('should undo a single-move trim')`.
- [ ] `apps/web/src/screens/tree-screen.test.tsx` › `it('should keep the branch if trimming is cancelled')`.
- [ ] `apps/web/src/screens/tree-screen.test.tsx` › `it('should fail to trim if the server refuses')`.

## End to end

- [ ] `smoke-tests/specs/tree.spec.ts` › `should trim a branch from the tree and rebuild it`; `pnpm smoke tree` passes.

## Verification

- [ ] Run `pnpm build`, `scripts/run-tests.sh --lint` and `scripts/run-tests.sh --coverage --e2e`; all green.
- [ ] Run the real app isolated (CLAUDE.md "Running the real app isolated"); `PATCH /api/settings {"onboarded":true}`, `POST /api/repertoires {"name":"Tree check","side":"white"}`, import `1. e4 e5 2. Nf3 (2. Nc3) *`. In a headless browser open `/tree?repertoire=<id>`, click `2.Nf3`: screenshot shows the board from White's side with the position after 2.Nf3 and f3 highlighted beside the tree, and the URL has `line=e2e4,e7e5,g1f3`. Open `/repertoires/<id>/browse`: URL becomes `/tree?repertoire=<id>`. At a 800 px wide viewport the board and tree stack and both are visible on scroll. Stop the app and remove its temp dir.
