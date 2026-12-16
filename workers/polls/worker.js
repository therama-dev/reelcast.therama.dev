// Vote store for Reelcast polls: a Cloudflare Worker over a D1 database (binding DB).
// Only the Reelcast server calls it, with "Authorization: Bearer <POLLS_SECRET>".
// The caller validates poll and option ids and passes keyed hashes, never raw IPs or cookies.
//
// Votes are final: one per voter per poll, never replaced. The tallies table holds a raw count per
// option, kept by a trigger on votes (schema.sql); results read from it. The votes table is only
// the guard against a second vote from the same browser.

const HEX64 = /^[a-f0-9]{64}$/;
const ID = /^[a-z0-9-]{1,120}$/;
const AWARD = /^[a-z0-9]{1,20}$/;
const VOTES_PER_NETWORK_MINUTE = 40;
// Each award's polls are keyed "{award}-{category}" and close at these instants (Unix seconds).
const CLOSES = {
  gg84: Date.parse("2027-01-11T01:00:00Z") / 1000, // 84th Golden Globes ceremony starts
  oscars99: Date.parse("2027-01-21T13:30:00Z") / 1000, // 99th Oscars nominations announced
};

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra },
  });

function authorized(request, env) {
  const secret = env.POLLS_SECRET || "";
  const header = request.headers.get("authorization") || "";
  if (secret.length < 32 || header.length !== secret.length + 7) return false;
  const a = new TextEncoder().encode(header);
  const b = new TextEncoder().encode("Bearer " + secret);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

const closesAt = (poll) => CLOSES[poll.split("-")[0]] ?? null;

async function results(env, poll, voter) {
  const rows = await env.DB.prepare("SELECT option, n FROM tallies WHERE poll = ?1")
    .bind(poll)
    .all();
  const counts = {};
  let total = 0;
  for (const row of rows.results) {
    counts[row.option] = row.n;
    total += row.n;
  }
  let myVote = null;
  if (voter) {
    const mine = await env.DB.prepare("SELECT option FROM votes WHERE poll = ?1 AND voter = ?2")
      .bind(poll, voter)
      .first();
    myVote = mine ? mine.option : null;
  }
  return { poll, counts, total, myVote };
}

// Every poll of one award: its total, and this voter's pick. Keys "{award}-..." sort between
// "{award}-" and "{award}." because "." follows "-".
async function summary(env, award, voter) {
  const low = award + "-";
  const high = award + ".";
  const totals = await env.DB.prepare(
    "SELECT poll, SUM(n) AS total FROM tallies WHERE poll >= ?1 AND poll < ?2 GROUP BY poll",
  )
    .bind(low, high)
    .all();
  const polls = {};
  for (const row of totals.results) polls[row.poll] = { total: row.total, myVote: null };
  if (voter) {
    const mine = await env.DB.prepare(
      "SELECT poll, option FROM votes WHERE voter = ?1 AND poll >= ?2 AND poll < ?3",
    )
      .bind(voter, low, high)
      .all();
    for (const row of mine.results) {
      polls[row.poll] = { total: polls[row.poll]?.total ?? 0, myVote: row.option };
    }
  }
  return { award, polls };
}

async function rateLimited(env, network, now) {
  const minute = Math.floor(now / 60);
  const row = await env.DB.prepare(
    "INSERT INTO vote_rate (network, minute, n) VALUES (?1, ?2, 1) " +
      "ON CONFLICT (network, minute) DO UPDATE SET n = n + 1 RETURNING n",
  )
    .bind(network, minute)
    .first();
  if (Math.random() < 0.02) {
    await env.DB.prepare("DELETE FROM vote_rate WHERE minute < ?1")
      .bind(minute - 5)
      .run();
  }
  return Boolean(row && row.n > VOTES_PER_NETWORK_MINUTE);
}

export default {
  async fetch(request, env) {
    if (request.method !== "POST") return json({ error: "Not found." }, 404);
    if (!authorized(request, env)) return json({ error: "Not found." }, 404);
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Invalid JSON." }, 400);
    }
    const { pathname } = new URL(request.url);
    const voter = body && body.voter;
    if (voter != null && (typeof voter !== "string" || !HEX64.test(voter))) {
      return json({ error: "Invalid voter." }, 400);
    }

    if (pathname === "/summary") {
      const award = body && body.award;
      if (typeof award !== "string" || !AWARD.test(award))
        return json({ error: "Invalid award." }, 400);
      return json(await summary(env, award, voter));
    }

    const poll = body && body.poll;
    if (typeof poll !== "string" || !ID.test(poll)) return json({ error: "Invalid poll." }, 400);

    if (pathname === "/results") return json(await results(env, poll, voter));

    if (pathname === "/vote") {
      const option = body.option;
      const network = body.network;
      if (!voter) return json({ error: "Voter required." }, 400);
      if (typeof option !== "string" || !ID.test(option))
        return json({ error: "Invalid option." }, 400);
      if (network != null && (typeof network !== "string" || !HEX64.test(network))) {
        return json({ error: "Invalid network." }, 400);
      }
      const now = Math.floor(Date.now() / 1000);
      const close = closesAt(poll);
      if (close !== null && now >= close) {
        return json({ error: "Voting has closed.", ...(await results(env, poll, voter)) }, 410);
      }
      if (network && (await rateLimited(env, network, now))) {
        return json({ error: "Too many votes. Try again in a minute." }, 429, {
          "Retry-After": "60",
        });
      }
      // Insert once; a repeat vote changes nothing and gets the first pick back with a 409.
      const inserted = await env.DB.prepare(
        "INSERT INTO votes (poll, voter, option, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4) " +
          "ON CONFLICT (poll, voter) DO NOTHING RETURNING option",
      )
        .bind(poll, voter, option, now)
        .first();
      const data = await results(env, poll, voter);
      return inserted
        ? json(data)
        : json({ error: "You've already voted in this poll.", ...data }, 409);
    }

    return json({ error: "Not found." }, 404);
  },
};
