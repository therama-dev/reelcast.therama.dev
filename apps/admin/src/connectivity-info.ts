export type ConnectionInfo = {
  purpose: string;
  check: string;
  diagnosis: string;
};

const connectionInfo: Readonly<Record<string, ConnectionInfo>> = {
  "admin-tunnel": {
    purpose: "Cloudflare Access protects the remote route from your browser to Reelcast Admin.",
    check: "This is a mapped connection. A sign-in redirect confirms the Access gate is responding. A successful remote sign-in verifies the full route to the Admin UI at that time.",
    diagnosis: "Check the Access policy and tunnel routing if the login screen never loads. If the screen loads and sign-in fails, check the admin account and session service.",
  },
  "admin-frontend": {
    purpose: "The Admin UI forwards requests to the private FastAPI service.",
    check: "The monitor calls the session endpoint through the Admin UI. HTTP 401 is expected for this unsigned request and confirms that the proxy and authentication gate responded.",
    diagnosis: "If this check fails, inspect the admin frontend proxy and the FastAPI service before investigating the public tunnel.",
  },
  "admin-ingest": {
    purpose: "FastAPI retrieves operational data from the Ingest API's private admin listener.",
    check: "FastAPI authenticates to the Ingest API and reads its connectivity snapshot. The previous readings are marked Stale if the listener becomes unavailable.",
    diagnosis: "Check the Ingest API process, its private listener, and the service credentials used by FastAPI.",
  },
  "admin-redis": {
    purpose: "FastAPI uses Redis to store admin sessions and sign-in rate limits.",
    check: "A Redis PING verifies that FastAPI can reach the session store using its configured credentials.",
    diagnosis: "Check Redis and its Docker network. A Redis outage can prevent sign-in or interrupt an active admin session.",
  },
  postgres: {
    purpose: "PostgreSQL stores Reelcast's release, article, and publishing data.",
    check: "The Ingest API runs an authenticated SELECT 1. Healthy means the database accepted the connection and executed the query.",
    diagnosis: "Check the database container, its Docker network, and connection availability. If a specific workflow still fails, check its database errors separately.",
  },
  redis: {
    purpose: "The Ingest API uses Redis to cache API responses and reduce repeated database work.",
    check: "An authenticated PING verifies that the cache service responds.",
    diagnosis: "Check the Redis container and its connection settings. Many cached reads can fall back to PostgreSQL, where response times may increase.",
  },
  scraper: {
    purpose: "The browser scraper retrieves article and release pages that need browser rendering.",
    check: "The Ingest API calls the scraper's internal health endpoint and expects HTTP 200.",
    diagnosis: "Check the scraper container and its network if the health check fails. For a single publisher, inspect the scheduled job's error.",
  },
  feeds: {
    purpose: "Huginn polls configured RSS and YouTube feeds and forwards eligible items into Reelcast's article pipeline.",
    check: "The monitor reads Huginn's recorded poll attempts and errors. A completed poll with zero new items is Healthy. Stale means the next expected poll is overdue.",
    diagnosis: "Select this connection to open Huginn feed polls. Compare the failing feed's last attempt, last success, and next expected poll with its error.",
  },
  huginn: {
    purpose: "The Huginn worker sends feed items to Reelcast through the private ingest gateway.",
    check: "A dedicated agent in the existing worker requests a read-only gateway health route every minute. A successful heartbeat confirms the worker can reach the gateway.",
    diagnosis: "A failed heartbeat points to the worker-to-gateway route. An overdue heartbeat points to worker scheduling or delivery. Check the adjacent gateway-to-Ingest-API row for the downstream hop.",
  },
  "huginn-gateway": {
    purpose: "The private gateway forwards article submissions to the Ingest API over Docker.",
    check: "The monitor sends an unsigned request and expects HTTP 401 from the Ingest API. That response confirms the request reached the backend's authentication gate.",
    diagnosis: "If the worker heartbeat is healthy and this row is down, check gateway forwarding, Docker DNS, and the Ingest API listener.",
  },
  "intake-evidence": {
    purpose: "Tracks the flow of new articles from enabled sources into the announcement pipeline.",
    check: "The monitor reads the most recent recorded arrival across enabled sources. A long gap is a signal to compare with Huginn's per-feed poll results.",
    diagnosis: "Compare the latest arrival with the feed results and the two gateway checks. A quiet period and a failed delivery may produce the same intake gap.",
  },
  website: {
    purpose: "Checks whether visitors can reach the public Reelcast website.",
    check: "The monitor sends a HEAD request to the website and expects HTTP 200.",
    diagnosis: "Check the public web deployment and DNS if the request fails. Use the statistics and API gateway checks to isolate data-loading problems.",
  },
  "site-edge": {
    purpose: "The deployed Reelcast website fetches data through Cloudflare on the way to the public API gateway.",
    check: "This is a mapped connection. Loading a live data page such as /stats provides an end-to-end check. The adjacent Cloudflare and gateway checks measure the API path from the monitor.",
    diagnosis: "If gateway checks are healthy and live pages show missing data, check the website's API configuration and server-side request logs.",
  },
  "public-edge": {
    purpose: "Cloudflare routes the public API hostname to the Docker gateway.",
    check: "The monitor sends a request to the public API health endpoint and expects HTTP 200 through the complete public route.",
    diagnosis: "Compare this with the direct gateway check. If the direct check is healthy, look at DNS, the Cloudflare tunnel, and hostname routing.",
  },
  "public-gateway": {
    purpose: "The public gateway forwards approved routes to the Ingest API.",
    check: "The monitor calls the gateway directly over Docker with the expected public hostname and checks for HTTP 200.",
    diagnosis: "Check nginx forwarding, Docker DNS, and the Ingest API if this direct check fails.",
  },
  stats: {
    purpose: "The public statistics page uses this API to read aggregate activity.",
    check: "The monitor calls the public statistics API and expects HTTP 200. The website check separately tests access to the public site.",
    diagnosis: "Compare the public API gateway status with the stats response. If the gateway is healthy, inspect the statistics endpoint and its database query.",
  },
  shortener: {
    purpose: "Provides short links used in shared Reelcast content.",
    check: "The monitor checks the configured service origin for a response. Open an existing short link to verify a specific redirect.",
    diagnosis: "Check the short-link hostname and gateway if the service is unreachable. For a broken individual link, inspect that link's stored destination.",
  },
  theatrical: {
    purpose: "The ingest backend imports city-wise theatrical listings and release information.",
    check: "The monitor checks whether the configured service origin responds. Scheduled ingest results show whether the listings were fetched and stored.",
    diagnosis: "Compare this check with the latest theatrical ingest run when listings look stale or a city is missing.",
  },
  tmdb: {
    purpose: "TMDB supplies movie and series metadata, artwork references, and identifiers used for matching.",
    check: "The monitor checks the service origin for a response. Authenticated metadata lookups run separately. A rate limit is reported as HTTP 429.",
    diagnosis: "For missing metadata, check an authenticated lookup from the Ingest API. Distinguish rate limiting, authentication errors, and network resets.",
  },
  omdb: {
    purpose: "OMDb supplies ratings and metadata for titles with an IMDb identifier.",
    check: "The monitor checks the service origin. The ratings workflow records the outcome of actual lookups.",
    diagnosis: "Compare ratings-job errors with origin reachability, the title's IMDb identifier, and the configured account.",
  },
  mdblist: {
    purpose: "MDBList supplies rating data used to enrich titles where configured.",
    check: "The monitor checks the service origin. The ratings workflow records the outcome of actual lookups.",
    diagnosis: "Check the ratings job for authorization or rate-limit errors when the service is reachable and ratings are missing.",
  },
  ollama: {
    purpose: "Ollama runs local models used by the article analysis workflow.",
    check: "The monitor checks the configured server origin. Analysis job results show whether a configured model actually ran.",
    diagnosis: "Check the model server and the requested model. Review the article queue if the server answers and analysis stalls.",
  },
  gemini: {
    purpose: "Gemini provides model responses for configured article and release analysis workflows.",
    check: "The monitor checks the service origin. Workflow records provide evidence for authenticated model calls.",
    diagnosis: "Check the analysis job for quota, credentials, and model availability when the endpoint is reachable.",
  },
  anthropic: {
    purpose: "Anthropic provides configured model capacity for article and release analysis.",
    check: "The monitor checks the service origin. Recent analysis runs provide evidence for authenticated model requests.",
    diagnosis: "Review the workflow's model, budget, and request errors if the endpoint is reachable and analysis is pending.",
  },
  "openai-compatible": {
    purpose: "The backend can use a configured OpenAI-compatible service for model requests.",
    check: "The monitor checks the configured origin. Recent analysis results show whether model requests succeeded.",
    diagnosis: "Compare the failing workflow with the configured provider, model name, and available quota.",
  },
  publishers: {
    purpose: "The browser scraper opens publisher pages to collect article or release details.",
    check: "This is a mapped connection covering many changing URLs. Each URL is fetched during its scheduled job.",
    diagnosis: "Inspect the individual article or release job to find the affected site and the fetch error.",
  },
  "backup-db": {
    purpose: "The backup worker exports PostgreSQL before storing the backup locally and uploading it.",
    check: "This is a mapped step. The backup job logs record whether the database export completed.",
    diagnosis: "Check PostgreSQL reachability, the backup worker's credentials, and the latest export result.",
  },
  "backup-local": {
    purpose: "The backup worker writes database dumps to local storage for recovery.",
    check: "This is a mapped step. The backup container's health check tracks successful job completion.",
    diagnosis: "Check the worker logs, local backup directory, and available disk space if a new backup is missing.",
  },
  "backup-nextcloud": {
    purpose: "The backup worker uploads the database dump to Nextcloud for an additional copy.",
    check: "The monitor reads the time of the last size-verified upload. An older timestamp can indicate a missed or failed backup.",
    diagnosis: "Check the backup worker logs for export, upload, and remote size-verification errors in that order.",
  },
};

export function connectionInfoFor({ id, from, to, kind }: {
  id: string;
  from: string;
  to: string;
  kind: string;
}): ConnectionInfo {
  if (Object.hasOwn(connectionInfo, id)) return connectionInfo[id];

  if (id.endsWith("-endpoint") && kind === "Endpoint reachability") {
    return {
      purpose: `The publishing worker uses ${to} to deliver configured Reelcast updates.`,
      check: "The monitor checks whether the service origin responds. The separate publishing queue row reports actual deliveries.",
      diagnosis: `If ${to} is reachable and delivery fails, open the publishing matrix and check the recorded delivery error.`,
    };
  }
  if (id.endsWith("-delivery") && kind === "Workflow activity") {
    return {
      purpose: `This row tracks actual publishing results for ${to}.`,
      check: "The monitor reads the latest completed delivery and most recent success in the recent queue.",
      diagnosis: `Open the publishing matrix to see the affected ${to} post, its delivery status, and retry details.`,
    };
  }
  return {
    purpose: `This connection shows how ${from} communicates with ${to}.`,
    check: kind === "Topology" ? "This is a mapped connection. Adjacent checks and workflow records can provide evidence for this route."
      : `The check type is ${kind.toLowerCase()}. Its last result and any error appear in Selected connection.`,
    diagnosis: "Compare the last check with adjacent connections to isolate the affected service.",
  };
}
