# Proposal

## Why

On onboarding step 1, "Continue" fires the rating save and moves to step 2 straight away. When the save fails
(server down, 400) the optimistic value is rolled back silently, so the user thinks their rating was saved while
settings still hold the 1500 Lichess blitz defaults.

## What Changes

- "Continue" waits for the rating save; while it runs the button shows a loading state and cannot be pressed again.
- On success the guided builder step is shown, as today.
- On failure the user stays on step 1 with their chosen values still in the fields, and an error toast shows the
  error message, so they can retry or skip setup.

## Capabilities

### New Capabilities

### Modified Capabilities
- `settings-and-onboarding`: "Onboarding step 1, rating" gains a failed-save scenario and moves to step 2 only after
  the save succeeds.

## Impact

- `apps/web/src/screens/onboarding/onboarding-screen.tsx` and its test. No API or server change.
