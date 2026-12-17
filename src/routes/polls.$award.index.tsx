import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { AwardBallot } from "@/components/polls/AwardBallot";
import { useMemo } from "react";
import { POLL_IMAGE_SIZES, awardPath, buildCatalog, pollImagePath, pollPath } from "@/lib/polls";
import { loadPollCatalog } from "@/lib/polls.functions";
import { absoluteUrl, breadcrumbJsonLd, edgeCacheHeaders, pageHead } from "@/lib/seo";

export const Route = createFileRoute("/polls/$award/")({
  loader: async ({ params }) => {
    const data = await loadPollCatalog();
    const catalog = buildCatalog(data);
    const award = catalog.getAward(params.award);
    if (award) return { award: award.id, catalog: data };
    // The first Oscar polls lived at /polls/{category}; those links still work.
    const old = catalog.getAwardPoll("oscars", params.award);
    if (old) throw redirect({ href: pollPath(old), statusCode: 301 });
    throw notFound();
  },
  head: ({ loaderData }) => {
    const award = loaderData ? buildCatalog(loaderData.catalog).getAward(loaderData.award) : null;
    if (!award) return {};
    const head = pageHead({
      title:
        award.mode === "winner"
          ? `${award.event} poll: predict the winners`
          : `${award.event} poll: pick the nominees from the shortlists`,
      description: `${award.description} Vote in ${award.polls.length} categories and see how other readers voted. ${award.closesLabel}`,
      path: awardPath(award.id),
      image: absoluteUrl(pollImagePath(award.id)),
      jsonLd: [
        breadcrumbJsonLd([
          { name: "Awards polls", path: "/polls" },
          { name: award.name, path: awardPath(award.id) },
        ]),
      ],
    });
    const { width, height } = POLL_IMAGE_SIZES.link;
    head.meta.push(
      { property: "og:image:width", content: String(width) },
      { property: "og:image:height", content: String(height) },
    );
    return head;
  },
  headers: () => edgeCacheHeaders(3600),
  component: AwardPage,
});

function AwardPage() {
  const { award, catalog } = Route.useLoaderData();
  const built = useMemo(() => buildCatalog(catalog), [catalog]);
  return <AwardBallot award={built.getAward(award)!} awards={built.awards} />;
}
