## MODIFIED Requirements

### Requirement: Onboarding step 2, guided first moves
The system SHALL show step 2 as the builder for the user's White repertoire (without builder tools), titled
"Let’s add your first move" until a move is saved, with progress pips counting saved moves towards a target of 4.
"Skip" (or "Finish" after a move was saved) marks the user onboarded and goes home; "Practice what you’ve added",
enabled after the first saved move and highlighted once 4 are saved, marks the user onboarded and goes to
practice. When the builder cannot be shown, step 2 SHALL show a card explaining why with a "Finish setup" button
that marks the user onboarded and goes home.

#### Scenario: Progress text
- **WHEN** the user has saved 2 moves
- **THEN** the intro reads "2 moves added, 2 to go. Answer your opponent’s reply."

#### Scenario: Target reached
- **WHEN** 4 or more moves are saved
- **THEN** all pips are on, the text suggests practising, and the practice button is the primary action

#### Scenario: No White repertoire
- **WHEN** no White repertoire exists
- **THEN** step 2 reads "You have no White repertoire yet. Create one from home to start building." with a
  "Finish setup" button that marks the user onboarded and goes home

#### Scenario: Repertoires loading or failed
- **WHEN** repertoires are still loading, or could not be loaded
- **THEN** step 2 reads "Loading your repertoires…" or "Your repertoires could not be loaded." with the same
  "Finish setup" button
