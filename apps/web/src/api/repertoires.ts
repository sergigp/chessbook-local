import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { AutofillWeights } from '@chessbook/domain/repertoire/autofill-weights';
import { Gap } from '@chessbook/domain/repertoire/gap';
import { ImportReport } from '@chessbook/domain/repertoire/import-report';
import { RemoveMoveResponse } from '@chessbook/domain/repertoire/remove-move-response';
import { RepertoireResponse } from '@chessbook/domain/repertoire/repertoire-response';
import { RepertoireDelta } from '@chessbook/domain/repertoire/repertoire-delta';
import { RepertoireMoveResponse } from '@chessbook/domain/repertoire/repertoire-move-response';
import { RepertoireOverview } from '@chessbook/domain/repertoire/repertoire-overview';
import { RepertoireSummary } from '@chessbook/domain/repertoire/repertoire-summary';
import { TreeNode } from '@chessbook/domain/repertoire/tree-node';
import { client, empty, parsed } from './http';

/** A saved move, by the position it is played from. */
export interface MoveRef {
  readonly epd: string;
  readonly uci: string;
}

/** `coverageThreshold: null` returns to the global setting, as the API contract has it. */
export interface RepertoirePatch {
  readonly name?: string;
  readonly coverageThreshold?: number | null;
}

export function listRepertoires(): Promise<RepertoireSummary[]> {
  return parsed(client.api.repertoires.$get(), RepertoireSummary.array());
}

export function createRepertoire(name: string, side: Side): Promise<RepertoireResponse> {
  return parsed(client.api.repertoires.$post({ json: { name, side } }), RepertoireResponse);
}

export function updateRepertoire(id: string, patch: RepertoirePatch): Promise<RepertoireResponse> {
  return parsed(client.api.repertoires[':id'].$patch({ param: { id }, json: patch }), RepertoireResponse);
}

export function deleteRepertoire(id: string): Promise<void> {
  return empty(client.api.repertoires[':id'].$delete({ param: { id } }));
}

export function getRepertoireOverview(id: string): Promise<RepertoireOverview> {
  return parsed(client.api.repertoires[':id'].overview.$get({ param: { id } }), RepertoireOverview);
}

export function getRepertoireTree(id: string): Promise<TreeNode[]> {
  return parsed(client.api.repertoires[':id'].tree.$get({ param: { id } }), TreeNode.array());
}

export function getRepertoireGaps(id: string, limit: number): Promise<Gap[]> {
  return parsed(
    client.api.repertoires[':id'].gaps.$get({ param: { id }, query: { limit: String(limit) } }),
    Gap.array(),
  );
}

/** Saves `line` (opponent replies + own moves) from the start position. */
export function addLine(id: string, line: readonly Uci[]): Promise<RepertoireDelta> {
  return parsed(
    client.api.repertoires[':id'].moves.$post({ param: { id }, json: { line: [...line] } }),
    RepertoireDelta,
  );
}

export function removeMove(id: string, move: MoveRef): Promise<RemoveMoveResponse> {
  return parsed(client.api.repertoires[':id'].moves.$delete({ param: { id }, json: move }), RemoveMoveResponse);
}

export function setMoveDisabled(id: string, move: MoveRef, disabled: boolean): Promise<RepertoireMoveResponse> {
  return parsed(
    client.api.repertoires[':id'].moves.$patch({ param: { id }, json: { ...move, disabled } }),
    RepertoireMoveResponse,
  );
}

export function saveNote(id: string, move: MoveRef, text: string): Promise<void> {
  return empty(client.api.repertoires[':id'].notes.$put({ param: { id }, json: { ...move, text } }));
}

/** Puts back the move a single removal took out, by the removal's undo token. */
export function restoreMove(id: string, token: string): Promise<RepertoireDelta> {
  return parsed(client.api.repertoires[':id'].moves.restore.$post({ param: { id }, json: { token } }), RepertoireDelta);
}

/** One autofill pass: over the whole repertoire, or only from `gapEpd`. */
export function autofill(id: string, weights: AutofillWeights, gapEpd?: string): Promise<RepertoireDelta> {
  return parsed(
    client.api.repertoires[':id'].autofill.$post({ param: { id }, json: { weights, ...(gapEpd ? { gapEpd } : {}) } }),
    RepertoireDelta,
  );
}

export function removeAutofilled(id: string): Promise<RepertoireDelta> {
  return parsed(client.api.repertoires[':id'].autofill.$delete({ param: { id } }), RepertoireDelta);
}

/** Removes the moves no longer needed for coverage; `dryRun` only counts them. */
export function trimRepertoire(id: string, dryRun: boolean): Promise<RepertoireDelta> {
  return parsed(client.api.repertoires[':id'].trim.$post({ param: { id }, json: { dryRun } }), RepertoireDelta);
}

export function importPgn(id: string, pgn: string): Promise<ImportReport> {
  return parsed(client.api.repertoires[':id'].import.$post({ param: { id }, json: { pgn } }), ImportReport);
}

export function importStudy(id: string, studyUrl: string): Promise<ImportReport> {
  return parsed(client.api.repertoires[':id'].import.$post({ param: { id }, json: { studyUrl } }), ImportReport);
}
