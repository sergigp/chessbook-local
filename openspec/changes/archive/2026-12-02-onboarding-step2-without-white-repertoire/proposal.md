# Proposal

## Why

Onboarding step 2 (`GuidedBuilder` in `onboarding-screen.tsx`) returns `null` while repertoires load, when they fail to
load, and when no White repertoire exists (repertoire routes are reachable before onboarding, so the default White
repertoire can be deleted). The step is then blank, without the "Skip"/"Finish" buttons, so the user cannot mark
onboarding done and the home screen keeps redirecting back to `/onboarding`. The spec currently describes that blank
step as intended.

## What Changes

- When step 2 cannot show the White builder, it shows a card instead of nothing: "Loading your repertoires…" while
  loading, "Your repertoires could not be loaded." on error, and "You have no White repertoire yet. Create one from
  home to start building." when none exists.
- The card always offers "Finish setup", which marks the user onboarded and goes home (as "Skip" does).

## Capabilities

### New Capabilities

### Modified Capabilities

- `settings-and-onboarding`: "Onboarding step 2, guided first moves" — scenario "No White repertoire" now shows a
  card with a way to finish onboarding.

## Impact

- Web: `screens/onboarding/onboarding-screen.tsx` and a new test. No server change.
