# Design

## Context

Server: `LichessStudy` zod schema in `apps/server/src/domain/pgn/lichess-study.ts` with an anchored `STUDY_URL`
regex. Web: an unanchored inline regex in `StudyForm`. The web already imports pure helpers from `@chessbook/domain`.

## Goals / Non-Goals

**Goals:** one source of truth for the study URL pattern; client never enables a URL the server rejects.

**Non-Goals:** moving the whole `LichessStudy` schema (with its branded transform) to the domain package; showing an
inline validation message.

## Decisions

- **Share the regex and an `isLichessStudyUrl(url)` predicate (trims first) from
  `packages/domain/src/repertoire/lichess-study-url.ts`.** Server keeps its schema and imports the regex. Alternative:
  duplicate the anchored regex in web — rejected, the two would drift again.
- **Self-answered open question**: the predicate trims, matching the server's `.trim()` before the regex, so pasted
  URLs with surrounding spaces stay valid.

## Risks / Trade-offs

- [Shared-contract change in `packages/domain`] → purely additive file; called out in the PR.
