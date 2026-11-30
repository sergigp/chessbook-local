import { zValidator } from '@hono/zod-validator';
import { matchError } from 'better-result';
import { Hono } from 'hono';
import { z } from 'zod';
import { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { LichessStudy } from '../../domain/pgn/lichess-study';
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
    .post('/:id/import', zValidator('param', RepertoireParams), zValidator('json', ImportRequest), async (c) => {
      const { id } = c.req.valid('param');
      const body = c.req.valid('json');
      const result =
        'pgn' in body
          ? await deps.importer.importPgn(id, body.pgn)
          : await deps.importer.importStudy(id, body.studyUrl);
      if (result.isOk()) return c.json(result.value, 200);
      return matchError(result.error, {
        RepertoireNotFound: (error) => c.json({ error: error.message }, 404),
        InvalidPgn: (error) => c.json({ error: error.message }, 422),
        StudyNotFound: (error) => c.json({ error: error.message }, 422),
      });
    })
    .get('/:id/export', zValidator('param', RepertoireParams), async (c) => {
      const result = await deps.exporter.exportPgn(c.req.valid('param').id);
      if (result.isErr()) return c.json({ error: result.error.message }, 404);
      const { name, pgn } = result.value;
      return c.text(pgn, 200, { 'content-disposition': `attachment; filename="${fileName(name)}.pgn"` });
    });
}

/** Header-safe file name: quotes, control and non-ASCII characters replaced. */
function fileName(name: string): string {
  return name.replace(/[^\x20-\x7e]|["\\]/g, '_');
}
