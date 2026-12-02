# Tasks

## 1. Server

- [x] 1.1 Add `createRootApp(app, webDist?)` in `apps/server/src/application/http/web-serving.ts`: mounts the API, answers unmatched `/api` and `/api/*` with 404 `{ error: 'Not found' }`, then serves static files and the `index.html` fallback when `webDist` is given
- [x] 1.2 Tests in `web-serving.test.ts`: unknown API GET → 404 JSON with and without a web build; client route → `index.html`; known API route still answered by the API
- [x] 1.3 Use it in `main.ts`; verify `pnpm check` is green
