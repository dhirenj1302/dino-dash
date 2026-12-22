CREATE TABLE IF NOT EXISTS players (
  player_key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  best_score INTEGER NOT NULL DEFAULT 0,
  best_level INTEGER NOT NULL DEFAULT 1,
  best_coins INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_players_best_score ON players(best_score DESC, updated_at ASC);
CREATE TABLE IF NOT EXISTS player_totals (player_key TEXT PRIMARY KEY, total_score INTEGER NOT NULL DEFAULT 0, games_played INTEGER NOT NULL DEFAULT 0);
