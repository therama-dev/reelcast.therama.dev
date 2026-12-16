-- Adds raw counts per candidate for final (insert-once) votes. Safe to run more than once.
CREATE TABLE IF NOT EXISTS tallies (
  poll TEXT NOT NULL,
  option TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (poll, option)
);
CREATE INDEX IF NOT EXISTS votes_voter ON votes (voter);
INSERT INTO tallies (poll, option, n)
  SELECT poll, option, COUNT(*) FROM votes WHERE true GROUP BY poll, option
  ON CONFLICT (poll, option) DO NOTHING;
CREATE TRIGGER IF NOT EXISTS votes_tally AFTER INSERT ON votes
BEGIN
  INSERT INTO tallies (poll, option, n) VALUES (NEW.poll, NEW.option, 1)
  ON CONFLICT (poll, option) DO UPDATE SET n = n + 1;
END;
