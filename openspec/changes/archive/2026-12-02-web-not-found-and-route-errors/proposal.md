# Proposal

## Why

The client router (`apps/web/src/app/app.tsx`) has no catch-all route and no `errorElement`. Opening an unknown URL
such as `/foo`, or any render error thrown inside a screen, shows react-router's default developer error page
("Unexpected Application Error!") without the top bar, so the user has no navigation back into the app.

## What Changes

- Unknown client URLs render a "Page not found" screen inside the app shell, with a "Back to home" button.
- A render error in a screen renders a "Something went wrong" screen inside the app shell, with the error message and
  a "Back to home" button. An error in the shell itself falls back to the same screen without the shell.

## Capabilities

### New Capabilities

### Modified Capabilities

- `web-shell`: "Route table" gains the not-found fallback and the route error screen.

## Impact

- Web: `app/app.tsx` (route config exported as `appRoutes` for tests), new `screens/not-found/` screens and test.
- No server or shared-contract change.
