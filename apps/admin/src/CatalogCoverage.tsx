import { useInfiniteQuery } from "@tanstack/react-query";
import { defaultStringifySearch, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminLink } from "./AdminLink";
import {
  catalogContext, catalogLabels, coverageEndpoint, coverageParams, coverageRoutePath, gapLabels, metadataLabels,
  parseCoverageSearch, ratingLabels, ratingStatusLabels, type Catalog, type CoveragePage, type CoverageSearch,
} from "./catalog-coverage-types";
import { api } from "./queries";
import { catalogCoverageRoute, type createAdminRouter } from "./router";

type AdminRouter = ReturnType<typeof createAdminRouter>;
const selectClass = "h-9 rounded-md border bg-background px-2";
const number = new Intl.NumberFormat("en-IN");

function CoverageCounts({ counts, search }: { counts: CoveragePage["counts"]; search: CoverageSearch }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <section aria-label="Catalog records" className="rounded-xl border bg-card p-4">
        <p className="text-sm text-muted-foreground">Catalog records</p>
        <p className="font-display text-2xl font-semibold">{number.format(counts.total)}</p>
      </section>
      <section aria-label="Missing ratings" className="rounded-xl border bg-card p-4">
        <p className="text-sm text-muted-foreground">Missing ratings</p>
        <AdminLink to={coverageRoutePath} search={{ ...search, gap: "ratings" }} aria-label="Filter titles with missing ratings"
          className="font-display text-2xl font-semibold text-primary hover:underline">{number.format(counts.missingRatings)}</AdminLink>
        <p className="text-xs text-muted-foreground">Of {number.format(counts.eligible)} confirmed matches</p>
      </section>
      <section aria-label="Missing metadata" className="rounded-xl border bg-card p-4">
        <p className="text-sm text-muted-foreground">Missing metadata</p>
        <AdminLink to={coverageRoutePath} search={{ ...search, gap: "metadata" }} aria-label="Filter titles with missing metadata"
          className="font-display text-2xl font-semibold text-primary hover:underline">{number.format(counts.missingMetadata)}</AdminLink>
      </section>
    </div>
  );
}

const theatricalFields = new Set(["genres", "runtime", "certificate"]);

function CoverageFilters({ search, onApply }: { search: CoverageSearch; onApply: (filters: CoverageSearch) => void }) {
  const [catalog, setCatalog] = useState<Catalog>(search.catalog ?? "ott");
  const [gap, setGap] = useState(search.gap ?? "");
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onApply(parseCoverageSearch(Object.fromEntries(new FormData(event.currentTarget))));
  }
  return (
    <form onSubmit={apply} className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
      <label className="grid gap-1 text-sm">Catalog
        <select name="catalog" value={catalog} onChange={(event) => {
          const value = event.target.value as Catalog;
          setCatalog(value);
          if (value === "ott" && theatricalFields.has(gap)) setGap("");
        }} className={selectClass}>
          {Object.entries(catalogLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">Coverage gap
        <select name="gap" value={gap} onChange={(event) => setGap(event.target.value)} className={selectClass}>
          <option value="">All records</option>
          <optgroup label="Missing ratings">
            <option value="ratings">{gapLabels.ratings}</option>
            {Object.entries(ratingLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </optgroup>
          <optgroup label="Missing metadata">
            <option value="metadata">{gapLabels.metadata}</option>
            {Object.entries(metadataLabels).filter(([key]) => catalog === "theatrical" || !theatricalFields.has(key))
              .map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </optgroup>
        </select>
      </label>
      <label className="grid min-w-0 flex-1 gap-1 text-sm">Title
        <Input name="q" type="search" maxLength={120} defaultValue={search.q ?? ""} />
      </label>
      <Button type="submit">Apply filters</Button>
      <Button variant="ghost" asChild><AdminLink to={coverageRoutePath} search={{}}>Clear filters</AdminLink></Button>
    </form>
  );
}

export function CatalogCoverage() {
  const search = catalogCoverageRoute.useSearch<AdminRouter>();
  const navigate = useNavigate();
  const query = useInfiniteQuery({
    queryKey: ["admin", "catalog-coverage", search],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) => {
      const params = coverageParams(search);
      if (pageParam) params.set("cursor", pageParam);
      return api<CoveragePage>(coverageEndpoint + "?" + params, { signal });
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const rows = query.data?.pages.flatMap((page) => page.data) ?? [];
  const counts = query.data?.pages[0]?.counts;
  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-7 sm:px-6">
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Ratings &amp; Catalog Coverage</h1>
        <p className="text-sm text-muted-foreground">Find missing scores and metadata in the OTT and theatrical catalogs.</p>
      </header>
      <CoverageFilters key={coverageParams(search).toString()} search={search}
        onApply={(filters) => void navigate({ href: coverageRoutePath + defaultStringifySearch(filters) })} />
      {query.isPending && <p role="status">Loading coverage…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {counts && <CoverageCounts counts={counts} search={search} />}
      {query.data && (rows.length ? <div className="overflow-x-auto rounded-xl border bg-card">
        <table aria-label="Catalog coverage" className="w-full min-w-[40rem] text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3">
          <thead className="border-b bg-muted/40 text-muted-foreground"><tr>
            {["Title", "Release date", "Missing ratings", "Missing metadata"].map((text) => <th scope="col" key={text}>{text}</th>)}
          </tr></thead>
          <tbody className="divide-y">{rows.map((row) => <tr key={row.id}>
            <td><AdminLink to="/v2/catalog/coverage/$kind/$id" params={{ kind: row.catalog, id: row.id }} search={search}
              className="font-medium text-primary hover:underline">{row.title}</AdminLink>
              <span className="block text-xs text-muted-foreground">{catalogContext(row)}</span></td>
            <td className="whitespace-nowrap">{row.releaseDate ?? "—"}</td>
            <td>{row.ratingGaps.length ? row.ratingGaps.map((key) => ratingLabels[key]).join(", ") :
              row.ratingStatus === "awaiting_match" ? ratingStatusLabels.awaiting_match : "—"}</td>
            <td>{row.metadataGaps.map((key) => metadataLabels[key]).join(", ") || "—"}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p role="status">No catalog records match these filters.</p>)}
      {query.hasNextPage && <Button variant="outline" onClick={() => void query.fetchNextPage()} disabled={query.isFetching}>
        {query.isFetchingNextPage ? "Loading…" : "Load more"}
      </Button>}
    </main>
  );
}
