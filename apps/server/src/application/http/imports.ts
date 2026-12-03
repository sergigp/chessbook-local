import { validator } from './validator';
import { matchError } from 'better-result';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { LichessStudy } from '../../domain/pgn/lichess-study';
import type { InvalidPgn, RepertoireNotFound, StudyNotFound } from '../../domain/repertoire/errors';
import type { PgnExporter } from '../../domain/services/pgn-exporter';
import type { PgnImporter } from '../../domain/services/pgn-importer';

const RepertoireParams = z.object({ id: RepertoireId });

const ImportRequest = z.union([
  z.strictObject({ pgn: z.string().min(1).max(20_000_000) }),
  z.strictObject({ studyUrl: LichessStudy }),
]);

export interface ImportsRouterDeps {
  readonly importer: PgnImporter;
  readonly exporter: PgnExporter;
}

export function importsRouter(deps: ImportsRouterDeps) {
  return new Hono()
    .post('/:id/import', validator('param', RepertoireParams), validator('json', ImportRequest), async (c) => {
      const { id } = c.req.valid('param');
      const body = c.req.valid('json');
      const result =
        'pgn' in body
          ? await deps.importer.importPgn(id, body.pgn)
          : await deps.importer.importStudy(id, body.studyUrl);
      if (result.isErr()) return importFailure(c, result.error);
      return c.json(result.value, 200);
    })
    .get('/:id/export', validator('param', RepertoireParams), async (c) => {
      const result = await deps.exporter.exportPgn(c.req.valid('param').id);
      if (result.isErr()) return exportFailure(c, result.error);
      const { name, pgn } = result.value;
      return c.text(pgn, 200, { 'content-disposition': `attachment; filename="${fileName(name)}.pgn"` });
    });
}

function importFailure(c: Context, error: RepertoireNotFound | InvalidPgn | StudyNotFound) {
  return matchError(error, {
    RepertoireNotFound: ({ message }) => c.json({ error: message }, 404),
    InvalidPgn: ({ message }) => c.json({ error: message }, 422),
    StudyNotFound: ({ message }) => c.json({ error: message }, 422),
  });
}

function exportFailure(c: Context, error: RepertoireNotFound) {
  return matchError(error, { RepertoireNotFound: ({ message }) => c.json({ error: message }, 404) });
}

/** Header-safe file name: quotes, control and non-ASCII characters replaced. */
function fileName(name: string): string {
  return name.replace(/[^\x20-\x7e]|["\\]/g, '_');
}
