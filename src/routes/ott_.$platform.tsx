import { createFileRoute } from "@tanstack/react-router";
import { PageUnavailable } from "@/components/seo/Breadcrumbs";
import { PlatformPageView } from "@/components/seo/PlatformPageView";
import { missingHead } from "@/lib/seo";
import { platformHead } from "@/lib/seo-pages";
import { loadPlatformRoute, pageCacheHeaders } from "@/lib/seo-routes";

// "ott_" keeps this page out of the /ott calendar layout: /ott/{platform} is a page of its own.
export const Route = createFileRoute("/ott_/$platform")({
  loader: ({ context, params }) => loadPlatformRoute(context.queryClient, params.platform),
  head: ({ loaderData }) =>
    loaderData?.data ? platformHead(loaderData.data) : missingHead("Streaming platform"),
  headers: ({ loaderData }) => pageCacheHeaders(!!loaderData?.data),
  component: PlatformRoutePage,
});

function PlatformRoutePage() {
  const { data, error } = Route.useLoaderData();
  if (!data)
    return (
      <PageUnavailable
        title="Platform unavailable"
        message={error ?? "Please try again shortly."}
      />
    );
  return <PlatformPageView page={data} />;
}
