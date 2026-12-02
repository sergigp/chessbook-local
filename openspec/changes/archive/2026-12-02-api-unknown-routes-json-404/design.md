# Design

## Context

`main.ts` builds `root = new Hono().route('/', app)` and, when `web/dist` exists, adds `serveStatic` for files and
`root.get('*', index.html)`. The API app (`createApp`) has `basePath('/api')` and its own `onError`, but no not-found
handler, so unmatched `/api` GETs fall through to the SPA fallback.

## Goals / Non-Goals

**Goals:** unknown `/api` routes answer the JSON error envelope with 404; SPA fallback unchanged for client routes.

**Non-Goals:** changing `AppType` or any existing route; 405 handling for known paths with the wrong method (they
also get 404, as Hono does today).

## Decisions

- **Catch-all in the root app, not in `createApp`.** Adding `all('*')` to `createApp` would leak into `AppType` used by
  the typed client. A `root.all('/api/*', …)` registered after `route('/', app)` and before the static handlers only
  sees requests the API did not match. Also `/api` itself (no trailing path) is covered with `root.all('/api', …)`.
- **Extract to `application/http/web-serving.ts`** as `createRootApp(app, webDist?)` so it can be tested with a temp
  `web/dist`; `main.ts` keeps only the `existsSync` check and the call.
- **Message "Not found"**, matching the `{ error }` envelope of the platform spec. Status 404 (not 501): the server
  cannot know whether a route is "not yet implemented".

## Risks / Trade-offs

- A client-side route starting with `/api` would no longer get `index.html`; none exists (route table in web-shell).
