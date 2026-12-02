## MODIFIED Requirements

### Requirement: Single-process web serving
The server SHALL, when the web app has been built, serve its static files from the same port as the API and answer any other GET outside `/api` with the web app's `index.html`; a request under `/api` that matches no route SHALL be answered with 404 and `{ "error": "Not found" }`, whether or not the web app is built. In development the web app runs on port 5173 and proxies `/api` to the server.

#### Scenario: Client-side route
- **WHEN** a built server receives `GET /repertoires/abc`
- **THEN** it answers with `index.html`

#### Scenario: Unknown API route
- **WHEN** the server receives `GET /api/does-not-exist`
- **THEN** it answers 404 with `{ "error": "Not found" }` and not `index.html`
