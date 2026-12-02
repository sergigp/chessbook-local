# Design

## Context

`createBrowserRouter([{ element: <AppLayout />, children: [...] }])` — no `path: '*'`, no `errorElement`. Without an
`errorElement`, react-router renders its built-in error page for 404s and thrown render errors, replacing the shell.

## Goals / Non-Goals

**Goals:** keep the shell (top bar, navigation) for unknown URLs and screen render errors.

**Non-Goals:** error reporting/logging, retry of the failed screen, changing per-screen API error handling.

## Decisions

- **Pathless child route with `errorElement`.** An `errorElement` on the layout route would replace `AppLayout` itself.
  Wrapping the screens in a pathless child `{ errorElement: <RouteErrorScreen />, children: [...] }` renders the error
  inside the layout's `<Outlet />`. The layout route also gets `errorElement: <RouteErrorScreen />` as a last resort
  for errors in the shell itself (shown without the shell).
- **`{ path: '*', element: <NotFoundScreen /> }`** inside the same pathless group, so it renders in the shell.
- **Reuse `EmptyState` + `Button`**, as the repertoire "not found" state does. Error text: the thrown `Error`'s
  message, or a generic fallback for non-Error values.
- **Export the route config as `appRoutes`** so a test can mount it with `createMemoryRouter`.

## Risks / Trade-offs

- The error screen shows the raw error message; acceptable for a local single-user app.
