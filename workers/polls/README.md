# Poll vote store

A small Cloudflare Worker (`reelcast-polls`) over a D1 database (`reelcast-polls`) that stores votes for the
`/polls` pages. Only the Reelcast server calls it, through `src/routes/api/polls.ts`.

- `POST /results` `{ poll, voter? }` returns `{ poll, counts, total, myVote }`.
- `POST /vote` `{ poll, option, voter, network? }` saves one vote per voter per poll (a new vote replaces the old
  one) and returns the same shape. More than 40 votes a minute from one network returns 429.

Both need `Authorization: Bearer <POLLS_SECRET>`. The same secret is set on the Worker and in Vercel as
`POLLS_SECRET`, with the Worker's URL as `POLLS_API_URL`. Without them the poll pages still render, and voting
says it is unavailable.

`schema.sql` creates the tables. This Worker is separate from the Reelcast app, which deploys on Vercel only.
