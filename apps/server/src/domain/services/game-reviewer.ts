import { playUci, type PlayedMove } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { GameReviewItem } from '@chessbook/domain/games/game-review-item';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { Settings } from '@chessbook/domain/settings/settings';
import { ratingBandFor, type RatingBand } from '../explorer/rating-band';
import { isMyGame, myOutcome, opponentOf, withReview, type Game } from '../games/game';
import { sameReview, type GameReview } from '../games/game-review';
import { pliesOf } from '../games/game-plies';
import { bookOf, findDeviation, followedPlies, type Deviation, type RepertoireBook } from '../games/deviation';
import { isNeeded, lineIncidence, moveProbability } from '../games/incidence';
import type { GameRepository } from '../../infrastructure/repositories/sqlite-game-repository';
import type { ExplorerClient } from '../../infrastructure/repositories/lichess-explorer-client';
import type { RepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import { settingsOrDefaults } from '../settings/stored-settings';
import type { SettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import type { OpeningBook } from '../../infrastructure/repositories/tsv-opening-book';
import type { Clock } from '../../infrastructure/shared/clock';
import type { TransactionScope, Transactor } from '../../infrastructure/shared/transactor';

export type ReviewKind = 'mistake' | 'gap';

/** A stored review shown in the list, with the move where the game left the repertoire. */
interface ListedReview {
  readonly game: Game;
  readonly review: GameReview & { readonly kind: ReviewKind; readonly ply: number };
  readonly plies: readonly PlayedMove[];
  readonly played: PlayedMove;
}

/** Reviews whose outcome changed in a pass. */
export interface ReviewCounts {
  readonly mistakes: number;
  readonly gaps: number;
}

export interface GameReviewerDeps {
  readonly games: GameRepository;
  readonly repertoires: RepertoireRepository;
  readonly repertoireMoves: RepertoireMoveRepository;
  /** Saves a changed review and the card it puts due together. */
  readonly transactor: Transactor;
  readonly settings: SettingsRepository;
  readonly explorer: ExplorerClient;
  readonly openingBook: OpeningBook;
  readonly clock: Clock;
}

interface ReviewContext {
  readonly repertoires: readonly { readonly repertoire: Repertoire; readonly book: RepertoireBook }[];
  readonly settings: Settings;
  readonly band: RatingBand;
}

export interface GameReviewer {
  /**
   * Re-reviews every stored game of the configured usernames against the repertoires of my side (§5.8). A newly found mistake puts the expected
   * move's card due now. Counts only reviews that changed.
   */
  reviewAll(): Promise<ReviewCounts>;
  /** Reviewed games where I deviated (mistake) or met a needed unprepared move (gap), newest first. */
  list(kind: ReviewKind | undefined): Promise<GameReviewItem[]>;
}

export function createGameReviewer(deps: GameReviewerDeps): GameReviewer {
  return {
    reviewAll: async () => {
      const context = await loadContext(deps);
      const games = await myGames(deps.games, context.settings);
      const changed = await games.reduce<Promise<readonly GameReview[]>>(async (reviews, game) => {
        const done = await reviews;
        const review = await reviewGame(deps, context, game);
        if (sameReview(review, game.review)) return done;
        await deps.transactor.run((scope) => saveReview(scope, deps.clock, game, review));
        return review ? [...done, review] : done;
      }, Promise.resolve([]));
      return countKinds(changed);
    },
    list: async (kind) => {
      const settings = settingsOrDefaults(await deps.settings.get());
      const band = ratingBandFor(settings);
      const listed = (await myGames(deps.games, settings)).flatMap((game) => listedReview(game, kind) ?? []);
      return Promise.all(listed.map((item) => toReviewItem(deps, band, item)));
    },
  };
}

async function myGames(games: GameRepository, settings: Settings): Promise<Game[]> {
  return (await games.list()).filter((game) => isMyGame(game, settings));
}

async function loadContext(deps: GameReviewerDeps): Promise<ReviewContext> {
  const settings = settingsOrDefaults(await deps.settings.get());
  const repertoires = await Promise.all(
    (await deps.repertoires.list()).map(async (repertoire) => ({
      repertoire,
      book: bookOf(await deps.repertoireMoves.listByRepertoire(repertoire.id)),
    })),
  );
  return { repertoires: repertoires.filter(({ book }) => book.size > 0), settings, band: ratingBandFor(settings) };
}

async function reviewGame(deps: GameReviewerDeps, context: ReviewContext, game: Game): Promise<GameReview | undefined> {
  const plies = pliesOf(game.pgn);
  const best = bestMatch(context, game.mySide, plies);
  if (!best) return undefined;
  const { repertoire, deviation } = best;
  switch (deviation.kind) {
    case 'mistake':
      return { repertoireId: repertoire.id, kind: 'mistake', ply: deviation.ply, expectedUci: deviation.expectedUci };
    case 'left':
      return { repertoireId: repertoire.id, kind: 'none', ply: deviation.ply };
    case 'end':
      return { repertoireId: repertoire.id, kind: 'none' };
    case 'novelty': {
      const incidence = await incidenceAt(deps.explorer, context.band, plies, deviation.ply, game.mySide);
      const threshold = repertoire.coverageThreshold ?? context.settings.coverageThreshold;
      const kind = isNeeded(incidence, deviation.ply, threshold) ? 'gap' : 'none';
      return { repertoireId: repertoire.id, kind, ply: deviation.ply };
    }
    default: {
      const never: never = deviation;
      return never;
    }
  }
}

/** Repertoire of my side the game followed the longest (first one on ties). */
function bestMatch(
  context: ReviewContext,
  side: Side,
  plies: readonly PlayedMove[],
): { readonly repertoire: Repertoire; readonly deviation: Deviation } | undefined {
  return context.repertoires
    .filter(({ repertoire }) => repertoire.side === side)
    .map(({ repertoire, book }) => ({ repertoire, deviation: findDeviation(plies, side, book) }))
    .reduce<{ repertoire: Repertoire; deviation: Deviation } | undefined>(
      (best, match) =>
        best && followedPlies(best.deviation, plies) >= followedPlies(match.deviation, plies) ? best : match,
      undefined,
    );
}

/** Incidence of the position reached by ply `ply`, from cached explorer data only. */
async function incidenceAt(
  explorer: ExplorerClient,
  band: RatingBand,
  plies: readonly PlayedMove[],
  ply: number,
  mySide: Side,
): Promise<number | undefined> {
  const opponentMoves = plies.slice(0, ply + 1).filter((move) => move.side !== mySide);
  const probabilities = await Promise.all(
    opponentMoves.map(async (move) =>
      moveProbability(await explorer.lichess(move.epdBefore, band, { cacheOnly: true }), move.uci),
    ),
  );
  return lineIncidence(probabilities);
}

/** Stores the new review; a mistake also puts the expected move's card due now. */
async function saveReview(
  scope: TransactionScope,
  clock: Clock,
  game: Game,
  review: GameReview | undefined,
): Promise<void> {
  await scope.games.save(withReview(game, review));
  if (review?.kind === 'mistake') await markExpectedDue(scope, clock, game, review);
}

async function markExpectedDue(scope: TransactionScope, clock: Clock, game: Game, review: GameReview): Promise<void> {
  const position = review.ply === undefined ? undefined : pliesOf(game.pgn)[review.ply];
  if (!position || !review.expectedUci) return;
  const move = await scope.moves.find(review.repertoireId, position.epdBefore, review.expectedUci);
  const card = move && (await scope.cards.findByMoveId(move.id));
  if (card) await scope.cards.save({ ...card, dueAt: clock.now().toISOString() });
}

function countKinds(reviews: readonly GameReview[]): ReviewCounts {
  return {
    mistakes: reviews.filter((review) => review.kind === 'mistake').length,
    gaps: reviews.filter((review) => review.kind === 'gap').length,
  };
}

/** The game's review when it is of `kind` (any listed kind when undefined) and its deviating move is known. */
function listedReview(game: Game, kind: ReviewKind | undefined): ListedReview | undefined {
  const review = game.review;
  if (!review || review.kind === 'none' || review.ply === undefined) return undefined;
  if (kind !== undefined && review.kind !== kind) return undefined;
  const plies = pliesOf(game.pgn);
  const played = plies[review.ply];
  return played && { game, review: { ...review, kind: review.kind, ply: review.ply }, plies, played };
}

async function toReviewItem(
  deps: GameReviewerDeps,
  band: RatingBand,
  { game, review, plies, played }: ListedReview,
): Promise<GameReviewItem> {
  const before = plies.slice(0, review.ply);
  const opponent = opponentOf(game);
  const expected = review.expectedUci && playUci(played.epdBefore, review.expectedUci);
  const incidence =
    review.kind === 'gap' ? await incidenceAt(deps.explorer, band, plies, review.ply, game.mySide) : undefined;
  return {
    gameId: game.id,
    source: game.source,
    url: game.url,
    playedAt: game.playedAt,
    mySide: game.mySide,
    opponent: opponent.name,
    opponentRating: opponent.rating,
    result: myOutcome(game),
    repertoireId: review.repertoireId,
    kind: review.kind,
    line: before.map((move) => move.uci),
    sanLine: before.map((move) => move.san),
    playedUci: played.uci,
    playedSan: played.san,
    expectedUci: expected?.uci,
    expectedSan: expected?.san,
    incidence,
    openingName: deps.openingBook.nameAlong([...before, played].map((move) => move.epdAfter))?.name,
  };
}
