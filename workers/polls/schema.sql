CREATE TABLE IF NOT EXISTS votes (
  poll TEXT NOT NULL,
  voter TEXT NOT NULL,
  option TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (poll, voter)
);
CREATE INDEX IF NOT EXISTS votes_poll_option ON votes (poll, option);
CREATE INDEX IF NOT EXISTS votes_voter ON votes (voter);
CREATE TABLE IF NOT EXISTS vote_rate (
  network TEXT NOT NULL,
  minute INTEGER NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (network, minute)
);
-- Raw count per candidate; results read only from here.
CREATE TABLE IF NOT EXISTS tallies (
  poll TEXT NOT NULL,
  option TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (poll, option)
);
CREATE TRIGGER IF NOT EXISTS votes_tally AFTER INSERT ON votes
BEGIN
  INSERT INTO tallies (poll, option, n) VALUES (NEW.poll, NEW.option, 1)
  ON CONFLICT (poll, option) DO UPDATE SET n = n + 1;
END;
