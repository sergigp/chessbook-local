# Spec Delta

## MODIFIED Requirements

### Requirement: Repertoire browse tree
The web app SHALL show at `/tree` the whole saved repertoire chosen by the `repertoire` query parameter as a collapsible
move tree in which a row is a chain of single-reply moves and a fork nests its replies one level deeper.
`/repertoires/:id/browse` SHALL redirect to `/tree?repertoire=<id>`, and the repertoire screen's Browse tab SHALL open
`/tree?repertoire=<id>`.

#### Scenario: Default expansion
- **WHEN** the tree is shown with the "All lines" filter
- **THEN** forks nested less than 3 levels deep start expanded, deeper ones collapsed, and each caret toggles its fork

#### Scenario: Move labels
- **WHEN** a row starts with a Black move
- **THEN** it is labelled `N…san`; White moves inside a row are labelled `N.san` and other Black moves plain SAN

#### Scenario: Move markers
- **WHEN** a move is mine
- **THEN** it shows a mastery dot (new when unpractised or mastery 0, weak below 50%, learning below 85%, strong
  otherwise) and a due mark when due; a gap shows a "Gap" tag; a row shows its first move's incidence

#### Scenario: Old browse URL
- **WHEN** the user opens `/repertoires/r1/browse`
- **THEN** the URL becomes `/tree?repertoire=r1` and the tree of `r1` is shown

#### Scenario: Tree fails to load
- **WHEN** the tree request fails
- **THEN** "Could not load this repertoire" is shown with the error and a "Try again" action that loads it again

## ADDED Requirements

### Requirement: Tree repertoire picker
The tree screen SHALL offer a "Repertoire" picker listing every repertoire, White ones first; choosing one SHALL set
`?repertoire=<id>` and clear the selected move. Without a `repertoire` parameter, or with one naming no repertoire,
the first repertoire of the list SHALL be shown.

#### Scenario: Default repertoire
- **WHEN** the user opens `/tree` with a Black and a White repertoire saved
- **THEN** the White repertoire's tree is shown and the picker shows it selected

#### Scenario: Switch repertoire
- **WHEN** the user picks another repertoire
- **THEN** the URL becomes `/tree?repertoire=<its id>` and its tree is shown with no move selected

#### Scenario: No repertoires
- **WHEN** no repertoire exists
- **THEN** "No repertoires yet" is shown with a "Back to home" action

### Requirement: Tree move selection
Clicking a move in the tree SHALL select it (URL `?line=<comma-separated UCI>`), mark it current, and show beside the
tree a read-only board, oriented to the repertoire's side, with the position after it and the move highlighted. The
selected move SHALL offer "Open in builder" and "Trim branch…".

#### Scenario: Nothing selected
- **WHEN** no `line` is given, or it is not a path of the tree
- **THEN** the board shows the start position and the panel says "Select a move to see its position and trim it."

#### Scenario: Select a move
- **WHEN** the user clicks `1…c5` in a White repertoire holding `1.e4 c5 2.Nc3`
- **THEN** the URL gets `line=e2e4,c7c5`, the board shows the position after `1…c5` from White's side, and
  "Open in builder" links to `/repertoires/<id>/build?line=e2e4,c7c5`

### Requirement: Trim a branch from the tree
"Trim branch…" SHALL open a confirmation titled "Trim <move label>?" with "Cancel", "Trim and rebuild" and "Trim".
Confirming SHALL remove the move and every move no longer reachable (transpositions kept), with their practice
history, and toast "Removed <san>" or "Removed <san> and N moves after it". Only a single-move trim can be undone.

#### Scenario: Confirmation wording
- **WHEN** saved moves follow the selected move
- **THEN** the confirmation says it removes the move "and up to N moves after it", with their practice history, and
  "This cannot be undone."; with none following it names only the move and its practice history

#### Scenario: Trim a branch
- **WHEN** the user trims `1…c5` from `1.e4 e5 2.Nf3` + `1.e4 c5 2.Nc3` and confirms "Trim"
- **THEN** `1…c5` and `2.Nc3` are removed, the toast reads "Removed c5 and 1 move after it" with no Undo, and the
  tree shows only `1.e4 e5 2.Nf3` with `1.e4` selected

#### Scenario: Trim and rebuild
- **WHEN** the user trims `1…c5` and confirms "Trim and rebuild"
- **THEN** the branch is removed and the builder opens at `/repertoires/<id>/build?line=e2e4`

#### Scenario: Undo a single-move trim
- **WHEN** the trimmed move had nothing saved after it and the user clicks "Undo" in the toast
- **THEN** the move is back in the tree

#### Scenario: Cancel
- **WHEN** the user cancels the confirmation
- **THEN** nothing is removed

#### Scenario: Trim fails
- **WHEN** the removal request fails
- **THEN** a toast shows the error and the tree still holds the move
