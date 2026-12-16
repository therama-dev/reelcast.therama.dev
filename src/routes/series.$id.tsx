import { createFileRoute } from "@tanstack/react-router";
import { PageUnavailable } from "@/components/seo/Breadcrumbs";
import { TitlePageView } from "@/components/seo/TitlePageView";
import { missingHead } from "@/lib/seo";
import { titleHead } from "@/lib/seo-pages";
import { loadTitleRoute, pageCacheHeaders } from "@/lib/seo-routes";

export const Route = createFileRoute("/series/$id")({
  loader: ({ context, params }) => loadTitleRoute(context.queryClient, "tv", params.id),
  head: ({ loaderData }) => (loaderData?.data ? titleHead(loaderData.data) : missingHead("Series")),
  headers: ({ loaderData }) => pageCacheHeaders(!!loaderData?.data),
  component: SeriesPage,
});

function SeriesPage() {
  const { data, error } = Route.useLoaderData();
  if (!data)
    return (
      <PageUnavailable title="Series unavailable" message={error ?? "Please try again shortly."} />
    );
  return <TitlePageView page={data} />;
}
