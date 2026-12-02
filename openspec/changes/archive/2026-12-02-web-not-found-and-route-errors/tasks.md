# Tasks

## 1. Web

- [x] 1.1 Add `NotFoundScreen` and `RouteErrorScreen` in `apps/web/src/screens/not-found/not-found-screen.tsx` (EmptyState, "Back to home" to `routes.home()`, breadcrumb)
- [x] 1.2 Export `appRoutes` from `app/app.tsx`; wrap the screens in a pathless child with `errorElement`, add `path: '*'`, and give the layout route an `errorElement`
- [x] 1.3 Test with `createMemoryRouter(appRoutes)`: `/foo` shows the top bar and "Page not found"; verify `pnpm check` is green
