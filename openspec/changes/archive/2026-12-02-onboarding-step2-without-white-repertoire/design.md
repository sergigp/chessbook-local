# Design

## Context

`GuidedBuilder` calls `useRepertoires()` and returns `null` unless a White repertoire is found. Step 1 already uses a
centered card layout (`styles.center` / `styles.card` / `styles.actions` in `onboarding.module.css`).

## Goals / Non-Goals

**Goals:** step 2 is never blank and always offers a way to finish onboarding.

**Non-Goals:** creating a White repertoire from onboarding (the user can do that from home after finishing); retrying
a failed load (the query client already retries once).

## Decisions

- **Reuse the step 1 card layout** for a small `StepUnavailable` component with a message and a primary
  "Finish setup" button calling `onFinish(routes.home())`. No new CSS.
- **One button label "Finish setup" in every state**: the user is not skipping a builder they can see; finishing
  sends them home, where they can create a repertoire or come back via settings.
- **Show the card while loading too**, so a slow or hung request never leaves the step blank.

## Risks / Trade-offs

- A brief "Loading your repertoires…" flash before the builder on normal loads; acceptable (data is usually cached
  from home).
