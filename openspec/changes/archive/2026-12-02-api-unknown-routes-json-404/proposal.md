# Proposal

## Why

When the web app is built (Docker / `pnpm start`), the server's SPA fallback answers every unmatched GET with
`index.html`, including unknown `/api/...` paths. A typo'd or not-yet-implemented API route then gets 200 `text/html`,
and the web client's `res.json()` throws a SyntaxError instead of a clean `ApiError` (it cannot see the 404/501 status
the api-client is built to handle). Other methods get Hono's plain-text 404, not the JSON error envelope.

## What Changes

- Any request under `/api` that no route matches (any method) is answered with 404 and `{ "error": "Not found" }`,
  whether or not the web app is built.
- The `index.html` fallback is kept only for non-`/api` GETs.

## Capabilities

### New Capabilities

### Modified Capabilities

- `platform`: "Single-process web serving" no longer serves `index.html` for `/api` paths; unknown API routes answer
  the JSON error envelope with 404.

## Impact

- Server: new `application/http/web-serving.ts` (root app composing the API, the `/api` 404 and the static web app)
  with tests; `main.ts` uses it (minimal change to the composition root).
- Web: no change; the api-client already turns a JSON 404 into `ApiError`.
