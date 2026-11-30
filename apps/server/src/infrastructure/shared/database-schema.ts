import type { Generated } from 'kysely';

/** Booleans are stored as 0/1, timestamps as ISO-8601 strings. */
export interface DatabaseSchema {
  settings: { key: string; value_json: string };
  repertoire: { id: string; name: string; side: string; coverage_threshold: number | null; created_at: string };
  repertoire_move: {
    id: string;
    repertoire_id: string;
    epd: string;
    uci: string;
    san: string;
    epd_after: string;
    mine: number;
    source: string;
    disabled: number;
    created_at: string;
  };
  note: { repertoire_id: string; epd: string; uci: string; text: string };
  srs_card: {
    move_id: string;
    state: number;
    stability: number;
    difficulty: number;
    due_at: string;
    last_review_at: string | null;
    reps: number;
    lapses: number;
    learning_steps: number;
    scheduled_days: number;
  };
  review_log: {
    id: Generated<number>;
    move_id: string;
    reviewed_at: string;
    outcome: string;
    session_id: string;
  };
  practice_session: { id: string; state_json: string; created_at: string; finished_at: string | null };
  explorer_cache: { source: string; epd: string; band: string; json: string; fetched_at: string };
  eval_cache: {
    epd: string;
    cp: number | null;
    mate: number | null;
    depth: number;
    best_uci: string | null;
    source: string;
    computed_at: string;
  };
  coverage_cache: { repertoire_id: string; version: string; json: string; computed_at: string };
  game: {
    id: string;
    source: string;
    url: string;
    played_at: string;
    my_side: string;
    white: string;
    black: string;
    white_rating: number | null;
    black_rating: number | null;
    result: string;
    time_class: string;
    pgn: string;
    repertoire_id: string | null;
    deviation_ply: number | null;
    deviation_kind: string | null;
    expected_uci: string | null;
  };
  daily_activity: { date: string; moves_practiced: number };
}
