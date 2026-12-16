# Poll vote store

A small Cloudflare Worker (`reelcast-polls`) over a D1 database (`reelcast-polls`) that stores votes for the
`/polls` pages. Only the Reelcast server calls it, through `src/routes/api/polls.ts`.

Poll keys are `{award}-{category}`, for example `gg84-best-director` or `oscars99-sound`.

- `POST /results` `{ poll, voter? }` returns `{ poll, counts, total, myVote }`.
- `POST /summary` `{ award, voter? }` returns `{ award, polls: { [poll]: { total, myVote } } }` for the polls
  whose keys start with `{award}-`. The award pages use it to show which categories a reader has voted in.
- `POST /vote` `{ poll, option, voter, network? }` saves one vote per voter per poll. Votes are final: a second
  vote returns 409 with the results and the first pick. After the award's close time (`CLOSES` in `worker.js`)
  it returns 410 with the results. More than 40 votes a minute from one network returns 429.

Counts come from the `tallies` table, which a trigger keeps in step with `votes`.

All three need `Authorization: Bearer <POLLS_SECRET>`. The same secret is set on the Worker and in Vercel as
`POLLS_SECRET`, with the Worker's URL as `POLLS_API_URL`. Without them the poll pages still render, and voting
says it is unavailable.

`schema.sql` creates the tables for a new database; `migrations/` holds the changes for an existing one, in
order. This Worker is separate from the Reelcast app, which deploys on Vercel only.
