## MODIFIED Requirements

### Requirement: Onboarding step 1, rating
The system SHALL start onboarding with "What’s your rating?" (breadcrumb "Getting started › Step 1 of 2") showing
the rating fields prefilled from settings; "Continue" saves rating, platform and time control and moves to step 2
once the save succeeds; if the save fails the user stays on step 1 with the chosen values and sees an error message;
"Skip setup" marks the user onboarded and goes home.

#### Scenario: Continue
- **WHEN** the user sets 1200 Chess.com rapid and clicks Continue
- **THEN** those three values are saved and the guided builder step is shown

#### Scenario: Continue fails
- **WHEN** the user clicks Continue and saving the rating fails
- **THEN** step 1 stays shown with the values the user chose and an error toast with the failure message appears

#### Scenario: Skip setup
- **WHEN** the user clicks "Skip setup"
- **THEN** `onboarded` true is saved and the user is taken to `/` (replacing history), even if the save fails
