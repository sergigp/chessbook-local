# Design

## Context

`OnboardingScreen` calls `useUpdateSettings().mutate(...)` then `setStep('build')` synchronously. The mutation is
optimistic and rolls the cache back on error with no feedback. The Settings screen already reports failed saves with
`useToast().show(error.message, { tone: 'danger' })`.

## Goals / Non-Goals

**Goals:** advance only after a successful save; tell the user when it fails.

**Non-Goals:** changing "Skip setup" (spec says it proceeds even if the save fails) or step 2 finish buttons;
changing `useUpdateSettings`.

## Decisions

- Move to step 2 in the mutation's `onSuccess` callback; show a danger toast in `onError`. Same pattern as the
  Settings screen, so no new UI component. Alternative (inline error text in the card) rejected: the toast is the
  app's existing convention for failed saves.
- Keep the local `rating` state on failure so the fields keep the user's choice although the cache rolls back
  (`value = rating ?? settings` already gives this when the user edited a field; when they did not, the fields show
  the settings, which are what was sent).
- Disable "Continue" with the Button's `loading` prop while the save is pending, to avoid double submits.

## Risks / Trade-offs

- [A slow server delays step 2] → the loading state on the button makes the wait visible.
