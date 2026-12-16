// Vote store for Reelcast polls: a Cloudflare Worker over a D1 database (binding DB).
// Only the Reelcast server calls it, with "Authorization: Bearer <POLLS_SECRET>".
// The caller validates poll and option ids and passes keyed hashes, never raw IPs or cookies.

const HEX64 = /^[a-f0-9]{64}$/;
const ID = /^[a-z0-9-]{1,120}$/;
const VOTES_PER_NETWORK_MINUTE = 40;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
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

async function results(env, poll, voter) {
  const rows = await env.DB.prepare(
    "SELECT option, COUNT(*) AS n FROM votes WHERE poll = ?1 GROUP BY option",
  )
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
    const poll = body && body.poll;
    const voter = body && body.voter;
    if (typeof poll !== "string" || !ID.test(poll)) return json({ error: "Invalid poll." }, 400);
    if (voter != null && (typeof voter !== "string" || !HEX64.test(voter))) {
      return json({ error: "Invalid voter." }, 400);
    }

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
      if (network) {
        const minute = Math.floor(now / 60);
        const row = await env.DB.prepare(
          "INSERT INTO vote_rate (network, minute, n) VALUES (?1, ?2, 1) " +
            "ON CONFLICT (network, minute) DO UPDATE SET n = n + 1 RETURNING n",
        )
          .bind(network, minute)
          .first();
        if (row && row.n > VOTES_PER_NETWORK_MINUTE) {
          return new Response(JSON.stringify({ error: "Too many votes. Try again in a minute." }), {
            status: 429,
            headers: { "Content-Type": "application/json", "Retry-After": "60" },
          });
        }
        if (Math.random() < 0.02) {
          await env.DB.prepare("DELETE FROM vote_rate WHERE minute < ?1")
            .bind(minute - 5)
            .run();
        }
      }
      await env.DB.prepare(
        "INSERT INTO votes (poll, voter, option, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4) " +
          "ON CONFLICT (poll, voter) DO UPDATE SET option = excluded.option, updated_at = excluded.updated_at",
      )
        .bind(poll, voter, option, now)
        .run();
      return json(await results(env, poll, voter));
    }

    return json({ error: "Not found." }, 404);
  },
};
