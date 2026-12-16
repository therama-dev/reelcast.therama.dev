import { createFileRoute } from "@tanstack/react-router";
import { PageUnavailable } from "@/components/seo/Breadcrumbs";
import { TitlePageView } from "@/components/seo/TitlePageView";
import { missingHead } from "@/lib/seo";
import { titleHead } from "@/lib/seo-pages";
import { loadTitleRoute, pageCacheHeaders } from "@/lib/seo-routes";

export const Route = createFileRoute("/movie/$id")({
  loader: ({ context, params }) => loadTitleRoute(context.queryClient, "movie", params.id),
  head: ({ loaderData }) => (loaderData?.data ? titleHead(loaderData.data) : missingHead("Movie")),
  headers: ({ loaderData }) => pageCacheHeaders(!!loaderData?.data),
  component: MoviePage,
});

function MoviePage() {
  const { data, error } = Route.useLoaderData();
  if (!data)
    return (
      <PageUnavailable title="Movie unavailable" message={error ?? "Please try again shortly."} />
    );
  return <TitlePageView page={data} />;
}
