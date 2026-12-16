CREATE TABLE IF NOT EXISTS votes (
  poll TEXT NOT NULL,
  voter TEXT NOT NULL,
  option TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (poll, voter)
);
CREATE INDEX IF NOT EXISTS votes_poll_option ON votes (poll, option);
CREATE TABLE IF NOT EXISTS vote_rate (
  network TEXT NOT NULL,
  minute INTEGER NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (network, minute)
);
