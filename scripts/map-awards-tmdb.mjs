#!/usr/bin/env node
/**
 * One-time TMDB mapping for the awards polls: finds the exact TMDB entry for every film, series and
 * person in the nominee lists and writes src/lib/awards/tmdb-map.gen.ts (ids plus poster or photo
 * paths). It only reads from TMDB; it writes no database and nothing else.
 *
 *   node scripts/map-awards-tmdb.mjs --env-file ../ott-ingest/.env
 *
 * The key comes from TMDB_READ_ACCESS_TOKEN, TMDB_READ_TOKEN or TMDB_API_KEY, in the environment or
 * in the file given with --env-file (only those three names are read from it). The key is never
 * printed. Matching is strict: a film must match its title exactly and come out in 2025 or later, a
 * series must match its name exactly, and a person must match their name exactly. When TMDB has more
 * than one exact match the script takes the one tied to the nominated film (people) or the most
 * popular, and lists it under "check"; pin the right id in TMDB_PINS (src/lib/awards/tmdb.ts) and run
 * it again. It exits with status 1 while anything is unchecked, or while more than 5% of the entries are missing.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(root, "src/lib/awards/tmdb-map.gen.ts");
const KEYS = ["TMDB_READ_ACCESS_TOKEN", "TMDB_READ_TOKEN", "TMDB_API_KEY"];

function readKey() {
  const at = process.argv.indexOf("--env-file");
  const fromFile = {};
  if (at > 0 && process.argv[at + 1]) {
    for (const line of readFileSync(process.argv[at + 1], "utf8").split("\n")) {
      const m = /^\s*(?:export\s+)?([A-Z_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (m && KEYS.includes(m[1])) fromFile[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
    }
  }
  for (const name of KEYS) {
    const value = (process.env[name] || fromFile[name] || "").trim();
    if (value) return value;
  }
  return null;
}

const key = readKey();
if (!key) {
  console.error(`No TMDB key found. Set one of ${KEYS.join(", ")} or pass --env-file <path>.`);
  process.exit(2);
}
const bearer = key.startsWith("eyJ");

let last = 0;
async function tmdb(path, params = {}) {
  // TMDB allows about 40 requests a second; one every 30 ms stays well under it.
  const wait = last + 30 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (!bearer) url.searchParams.set("api_key", key);
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, {
      headers: {
        accept: "application/json",
        ...(bearer ? { authorization: `Bearer ${key}` } : {}),
      },
    });
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      continue;
    }
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`TMDB ${path} answered ${res.status}`);
    return res.json();
  }
  throw new Error(`TMDB ${path} kept refusing (429)`);
}

const norm = (t) =>
  (t ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const year = (d) => Number((d ?? "").slice(0, 4)) || null;

// The poll data, loaded the way the app builds it (TypeScript and the "@" alias).
const jiti = createJiti(import.meta.url, { alias: { "@": resolve(root, "src") } });
const { awards } = await jiti.import(resolve(root, "src/lib/polls.ts"));
const { TMDB_PINS } = await jiti.import(resolve(root, "src/lib/awards/tmdb.ts"));
const { POLL_FILM_TMDB } = await jiti.import(resolve(root, "src/lib/poll-films.ts"));

// Every name to match, with the films each person is nominated for.
const wanted = { movie: new Set(), tv: new Set(), person: new Map() };
for (const award of awards)
  for (const poll of award.polls)
    for (const o of poll.options) {
      if (o.media) wanted[o.media].add(o.film);
      if (o.person) {
        const films = wanted.person.get(o.person) ?? new Set();
        films.add(norm(o.film));
        wanted.person.set(o.person, films);
      }
    }

const map = { movie: {}, tv: {}, person: {} };
const missing = [];
const check = [];

async function byId(kind, id, name) {
  const body = await tmdb(`/${kind}/${id}`);
  if (!body) return missing.push(`${kind}: ${name} (id ${id} not found on TMDB)`);
  const found = body.title ?? body.name;
  const path = kind === "person" ? body.profile_path : body.poster_path;
  map[kind][name] = { id, name: found, path: path ?? null };
  if (norm(found) !== norm(name) && norm(body.original_title ?? body.original_name) !== norm(name))
    check.push(`${kind}: ${name} is pinned to "${found}" (${id})`);
  if (!path)
    missing.push(
      `${kind}: ${name} (${id}) has no ${kind === "person" ? "photo" : "poster"} on TMDB yet`,
    );
}

async function search(kind, name, films) {
  const body = await tmdb(`/search/${kind}`, { query: name, include_adult: "false" });
  const results = body?.results ?? [];
  let exact = results.filter(
    (r) =>
      norm(r.title ?? r.name) === norm(name) ||
      norm(r.original_title ?? r.original_name) === norm(name),
  );
  if (kind === "movie")
    exact = exact.filter((r) => !year(r.release_date) || year(r.release_date) >= 2025);
  if (kind === "person" && exact.length > 1) {
    // Prefer the person credited on the nominated film (TMDB's known-for list).
    const credited = exact.filter((r) =>
      (r.known_for ?? []).some((k) => films.has(norm(k.title ?? k.name))),
    );
    if (credited.length >= 1) exact = credited;
  }
  if (!exact.length) return missing.push(`${kind}: ${name} (no exact match on TMDB)`);
  const pick = [...exact].sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))[0];
  if (exact.length > 1)
    check.push(
      `${kind}: ${name} has ${exact.length} exact matches; took ${pick.id} (${pick.title ?? pick.name}, ${
        pick.release_date ?? pick.first_air_date ?? pick.known_for_department ?? "?"
      }). Others: ${exact
        .filter((r) => r !== pick)
        .map((r) => r.id)
        .join(", ")}`,
    );
  // The detail call gives the current poster or photo, not the search index's copy.
  await byId(kind, pick.id, name);
}

for (const kind of ["movie", "tv", "person"]) {
  const names = kind === "person" ? [...wanted.person.keys()] : [...wanted[kind]];
  for (const name of names.sort()) {
    const pinned =
      TMDB_PINS[`${kind}:${name}`] ?? (kind === "movie" ? POLL_FILM_TMDB[name] : undefined);
    if (pinned) await byId(kind, pinned, name);
    else await search(kind, name, wanted.person.get(name) ?? new Set());
  }
}

const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
const data = {
  generatedAt: new Date().toISOString(),
  movie: sorted(map.movie),
  tv: sorted(map.tv),
  person: sorted(map.person),
};
writeFileSync(
  OUT,
  `// Written by scripts/map-awards-tmdb.mjs. Don't edit by hand: pin a match in TMDB_PINS (tmdb.ts)
// and run the script again.
import type { TmdbMap } from "./tmdb";

export const TMDB_MAP: TmdbMap = ${JSON.stringify(data, null, 2)};
`,
);

try {
  execFileSync("npx", ["prettier", "--write", OUT], { cwd: root, stdio: "ignore" });
} catch {
  // Formatting is cosmetic; the file is valid either way.
}

const count = (k) => Object.keys(map[k]).length;
console.log(
  `Mapped ${count("movie")}/${wanted.movie.size} films, ${count("tv")}/${wanted.tv.size} series, ` +
    `${count("person")}/${wanted.person.size} people. Wrote ${OUT}`,
);
if (check.length) console.log(`\nCheck these by hand:\n- ${check.join("\n- ")}`);
if (missing.length) console.log(`\nMissing:\n- ${missing.join("\n- ")}`);
// Up to 5% of the entries may fail to get a poster or a match; they are listed above but do not fail the run.
const total = wanted.movie.size + wanted.tv.size + wanted.person.size;
const MAX_MISSING_SHARE = 0.05;
const missingShare = missing.length / total;
console.log(
  `\nMissing: ${missing.length}/${total} (${(missingShare * 100).toFixed(1)}%, allowed up to ${MAX_MISSING_SHARE * 100}%).`,
);
process.exit(check.length || missingShare > MAX_MISSING_SHARE ? 1 : 0);
