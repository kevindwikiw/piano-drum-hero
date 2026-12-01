-- Turso / libSQL schema for shared community songs
CREATE TABLE IF NOT EXISTS songs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  artist TEXT NOT NULL DEFAULT 'Community Upload',
  bpm INTEGER NOT NULL DEFAULT 120,
  duration REAL NOT NULL DEFAULT 0,
  instrument TEXT NOT NULL DEFAULT 'piano',
  tracks_json TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX IF NOT EXISTS idx_songs_created_at ON songs(created_at DESC);
