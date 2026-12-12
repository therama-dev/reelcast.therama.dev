import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminLink } from "./AdminLink";
import { useAdminSession } from "./AdminSession";
import { api } from "./queries";

const route = getRouteApi("/v2/editorial/imports");
const path = "v2/editorial/imports";
const jobsKey = ["admin", "article-imports", "jobs"] as const;
const levels = {
  queued: "Queued", fetching: "Fetching article", analyzing: "Analyzing and writing", retry_wait: "Waiting to retry",
  awaiting_confirmation: "Already on ReelCast", ready: "Draft ready", failed: "Conversion failed",
};
const messages: Record<string, string> = {
  unsafe_url: "Enter a public HTTP or HTTPS article URL without credentials.",
  source_blocked: "The publisher blocks access to this article. Try another source.",
  source_not_article: "This page did not provide enough readable article text. Try another source.",
  source_timeout: "The publisher could not be reached in time.",
  provider_limited: "The provider is temporarily rate limited.",
  provider_unavailable: "The article provider is temporarily unavailable.",
  invalid_generation: "The AI could not produce a draft with valid supporting evidence.",
  import_disabled: "Article conversion is unavailable.",
};

type Option = { value: string; label: string };
type Capabilities = { url: boolean; search: boolean; regions: Option[]; languages: Option[]; windows: Option[] };
type Result = { url: string; title: string; publisher: string; publishedAt: string | null; pageAge: string | null;
  snippet: string | null; relatedSources: { title: string; url: string; publisher: string }[] };
type Search = { results: Result[]; expanded: boolean; broaderSearchUsed: boolean };
type Job = { id: string; status: keyof typeof levels; source: { url: string; name: string | null; title: string | null };
  draftId: string | null; articleId: string | null; matchedArticleId: string | null; matchedArticleUrl: string | null; retryable: boolean;
  nextAttemptAt: string; errorCode: string | null };
type Jobs = { data: Job[]; nextCursor: string | null };
type JobDetail = { data: Job };
type JobAction = { sourceUrl: string; inputMode: "search" | "url" } |
  { jobId: string; existingArticleId?: string };

function host(url: string) {
  try { return new URL(url).hostname; } catch { return "Article source"; }
}

function displayDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString() : "";
}

function Selector({ label, value, options, onChange }: { label: string; value: string; options: Option[]; onChange: (s: string) => void }) {
  return (
    <label className="grid gap-1 text-sm">
      {label}
      <select className="h-10 rounded-md border bg-background px-3" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
  );
}

export function ArticleImports() {
  const { csrf } = useAdminSession();
  const { job: jobId } = route.useSearch();
  const navigate = route.useNavigate();
  const client = useQueryClient();
  const [keyword, setKeyword] = useState("");
  const [region, setRegion] = useState("IN");
  const [language, setLanguage] = useState("");
  const [window, setWindow] = useState("week");
  const [sourceUrl, setSourceUrl] = useState("");
  const [cursor, setCursor] = useState<string | null>(null);
  const capabilities = useQuery({ queryKey: ["admin", "article-imports", "capabilities"],
    queryFn: ({ signal }) => api<Capabilities>(path + "/capabilities", { signal }) });
  const jobs = useQuery({ queryKey: [...jobsKey, cursor],
    queryFn: ({ signal }) => api<Jobs>(path + "/jobs" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""), { signal }) });
  const detail = useQuery({ queryKey: [...jobsKey, "detail", jobId], enabled: Boolean(jobId),
    queryFn: ({ signal }) => api<JobDetail>(path + "/jobs/" + jobId, { signal }),
    refetchInterval: ({ state }) => {
      const status = state.data?.data.status;
      return status && ["queued", "fetching", "analyzing", "retry_wait"].includes(status) ? 3000 : false;
    },
  });
  const job = detail.data?.data;
  const headers = { "content-type": "application/json", "x-csrf-token": csrf };
  const search = useMutation({
    mutationFn: () => api<Search>(path + "/search", { method: "POST", headers,
      body: JSON.stringify({ query: keyword.trim(), region, ...(language ? { language } : {}), window }) }),
  });
  const convert = useMutation({
    mutationFn: (input: JobAction) => {
      if ("sourceUrl" in input) return api<JobDetail>(path + "/jobs", { method: "POST", headers, body: JSON.stringify(input) });
      const suffix = input.existingArticleId ? "/continue" : "/retry";
      return api<JobDetail>(path + "/jobs/" + input.jobId + suffix, {
        method: "POST", headers: input.existingArticleId ? headers : { "x-csrf-token": csrf },
        body: input.existingArticleId ? JSON.stringify({ existingArticleId: input.existingArticleId }) : undefined,
      });
    },
    onSuccess: (result) => {
      client.setQueryData([...jobsKey, "detail", result.data.id], result);
      if (jobId && result.data.id !== jobId) client.setQueryData([...jobsKey, "detail", jobId], result);
      void client.invalidateQueries({ queryKey: jobsKey });
      void navigate({ search: { job: result.data.id } });
    },
  });
  const enabled = capabilities.data;
  const jobTitle = job?.source.title || (job ? host(job.source.url) : "Conversion");
  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (keyword.trim().length >= 2) search.mutate();
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6">
      <h1 className="font-display text-3xl font-semibold sm:text-4xl">Import Articles</h1>
      {capabilities.isPending && <p role="status">Checking available import options…</p>}
      {capabilities.isError && <p role="alert" className="text-destructive">{capabilities.error.message}</p>}
      <Tabs key={enabled?.search === false ? "url-first" : "search-first"}
        defaultValue={enabled?.search === false ? "url" : "search"} className="space-y-4">
        <TabsList>
          <TabsTrigger value="search">Search the web</TabsTrigger>
          <TabsTrigger value="url">Paste a URL</TabsTrigger>
        </TabsList>
        <TabsContent value="search" className="space-y-4">
          {enabled?.search === false && <p role="status" className="text-muted-foreground">Web search is unavailable. You can paste a publisher link when URL import is enabled.</p>}
          <form onSubmit={submitSearch} className="grid items-end gap-3 rounded-xl border bg-card p-4 sm:grid-cols-3">
            <label className="grid gap-1 text-sm sm:col-span-3">Keywords
              <Input required minLength={2} maxLength={400} value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="Telugu OTT releases this week" />
            </label>
            <Selector label="Market" value={region} options={enabled?.regions ?? []} onChange={setRegion} />
            <Selector label="Language" value={language} options={[{ value: "", label: "Auto (from keywords)" }, ...(enabled?.languages ?? [])]} onChange={setLanguage} />
            <Selector label="Date range" value={window} options={enabled?.windows ?? []} onChange={setWindow} />
            <Button type="submit" disabled={!enabled?.search || search.isPending || keyword.trim().length < 2} className="w-fit">
              {search.isPending ? "Searching…" : "Search"}
            </Button>
          </form>
          {search.isError && <p role="alert" className="text-destructive">{search.error.message}</p>}
          {search.data && (
            <section aria-label="Search results" className="space-y-2">
              <p role="status" className="text-sm text-muted-foreground">
                {search.data.results.length ? `${search.data.results.length} results` : "No matching articles found."}
                {search.data.broaderSearchUsed && " Includes broader web results."}
                {search.data.expanded && " Search terms were broadened."}
              </p>
              {search.data.results.length > 0 && <ul className="divide-y rounded-xl border bg-card">
                {search.data.results.map((result) => (
                  <li key={result.url} className="grid gap-3 p-4 sm:grid-cols-[1fr_auto]">
                    <div className="min-w-0 space-y-1">
                      <h2 className="break-words font-semibold">{result.title}</h2>
                      <p className="text-sm text-muted-foreground">{result.publisher}
                        {result.publishedAt ? " · " + displayDate(result.publishedAt) : result.pageAge ? " · Page age " + result.pageAge : ""}
                      </p>
                      {result.snippet && <p className="text-sm">{result.snippet}</p>}
                      <a href={result.url} target="_blank" rel="noreferrer" className="text-sm text-primary underline">Open source</a>
                      {result.relatedSources.length > 0 && (
                        <details className="text-sm">
                          <summary className="cursor-pointer">Related coverage ({result.relatedSources.length})</summary>
                          <ul className="space-y-1 pl-4">{result.relatedSources.map((source) => (
                            <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer" className="text-primary underline">
                              {source.publisher} · {source.title}
                            </a></li>
                          ))}</ul>
                        </details>
                      )}
                    </div>
                    <Button type="button" disabled={!enabled?.url || convert.isPending} onClick={() => convert.mutate({ sourceUrl: result.url, inputMode: "search" })}>
                      Convert to draft
                    </Button>
                  </li>
                ))}
              </ul>}
            </section>
          )}
        </TabsContent>
        <TabsContent value="url">
          <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={(event) => {
            event.preventDefault();
            if (sourceUrl.trim()) convert.mutate({ sourceUrl: sourceUrl.trim(), inputMode: "url" });
          }}>
            <label className="grid gap-1 text-sm">Publisher article URL
              <Input required type="url" maxLength={2048} value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://publisher.example/movies/story" />
            </label>
            {enabled?.url === false && <p role="status" className="text-muted-foreground">URL import is unavailable.</p>}
            <Button type="submit" disabled={!enabled?.url || convert.isPending || !sourceUrl.trim()} className="w-fit">Convert to draft</Button>
          </form>
        </TabsContent>
      </Tabs>
      {convert.isPending && <p role="status">Submitting import…</p>}
      {convert.isError && <p role="alert" className="text-destructive">{convert.error.message}</p>}
      {detail.isLoading && <p role="status">Loading import…</p>}
      {detail.isError && <p role="alert" className="text-destructive">{detail.error.message}</p>}
      {job && (
        <section aria-labelledby="conversion-title" className="space-y-3 rounded-xl border bg-card p-4">
          <h2 id="conversion-title" className="break-words font-display text-lg font-semibold">{jobTitle}</h2>
          <p role="status" className="text-sm">{job.articleId ? "Published" : levels[job.status]}
            {job.status === "retry_wait" && " · " + new Date(job.nextAttemptAt).toLocaleString()}</p>
          {job.errorCode && <p className="text-sm text-muted-foreground">{messages[job.errorCode] ?? "The conversion could not be completed."}</p>}
          {job.status === "awaiting_confirmation" && job.matchedArticleId && (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              {job.matchedArticleUrl && <a href={job.matchedArticleUrl} target="_blank" rel="noreferrer" className="text-primary underline">
                View existing story on ReelCast
              </a>}
              <Button type="button" variant="outline" disabled={!enabled?.url || convert.isPending}
                onClick={() => convert.mutate({ jobId: job.id, existingArticleId: job.matchedArticleId ?? undefined })}>
                Create editorial draft anyway
              </Button>
            </div>
          )}
          {job.status === "failed" && job.retryable && <Button variant="outline" disabled={!enabled?.url || convert.isPending}
            onClick={() => convert.mutate({ jobId: job.id })}>Retry import</Button>}
          {job.draftId && <AdminLink className="text-sm font-medium text-primary underline" to="/v2/editorial/publishing" search={{ draft: job.draftId }}>
            {job.articleId ? "Open publication" : "Review draft"}
          </AdminLink>}
        </section>
      )}
      <section aria-labelledby="recent-imports" className="space-y-2">
        <h2 id="recent-imports" className="font-display text-lg font-semibold">Recent imports</h2>
        {jobs.isPending && <p role="status" className="text-sm">Loading recent imports…</p>}
        {jobs.isError && <p role="alert" className="text-destructive">{jobs.error.message}</p>}
        {jobs.data?.data.length === 0 && <p className="text-sm text-muted-foreground">No imports yet.</p>}
        {jobs.data && jobs.data.data.length > 0 && <ul className="divide-y rounded-xl border bg-card">
          {jobs.data.data.map((item) => {
            const current = job?.id === item.id ? job : item;
            return (
              <li key={item.id}>
                <AdminLink to="/v2/editorial/imports" search={{ job: item.id }} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm hover:bg-muted">
                  <span className="break-words">{current.source.title || host(current.source.url)}</span>
                  <span className="text-muted-foreground">{current.articleId ? "Published" : levels[current.status]}</span>
                </AdminLink>
              </li>
            );
          })}
        </ul>}
        {(cursor || jobs.data?.nextCursor) && <div className="flex gap-2">
          {cursor && <Button variant="outline" onClick={() => setCursor(null)}>Newest</Button>}
          {jobs.data?.nextCursor && <Button variant="outline" onClick={() => setCursor(jobs.data?.nextCursor ?? null)}>Older imports</Button>}
        </div>}
      </section>
    </main>
  );
}
