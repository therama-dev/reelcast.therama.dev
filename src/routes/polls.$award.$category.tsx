import { createFileRoute, notFound } from "@tanstack/react-router";
import { CategoryPoll } from "@/components/polls/CategoryPoll";
import { useMemo } from "react";
import { POLL_IMAGE_SIZES, awardPath, buildCatalog, pollImagePath, pollPath } from "@/lib/polls";
import { loadPollCatalog } from "@/lib/polls.functions";
import { absoluteUrl, breadcrumbJsonLd, edgeCacheHeaders, pageHead } from "@/lib/seo";

export const Route = createFileRoute("/polls/$award/$category")({
  loader: async ({ params }) => {
    const catalog = await loadPollCatalog();
    const poll = buildCatalog(catalog).getAwardPoll(params.award, params.category);
    if (!poll) throw notFound();
    return { id: poll.id, catalog };
  },
  head: ({ loaderData }) => {
    const built = loaderData ? buildCatalog(loaderData.catalog) : null;
    const poll = built?.getPoll(loaderData!.id) ?? null;
    const award = poll ? built!.getAward(poll.award) : null;
    if (!poll || !award) return {};
    const shown = poll.options
      .slice(0, 3)
      .map((o) => o.label)
      .join(", ");
    const head = pageHead({
      title: `${poll.question} ${award.event} poll`,
      description:
        award.mode === "winner"
          ? `Predict the ${award.event} ${poll.category} winner from ${poll.options.length} nominees, including ${shown}, and see how other readers voted.`
          : `Pick who should be nominated for ${poll.category} from the ${poll.options.length} titles on the shortlist, including ${shown}, and see how other readers voted.`,
      path: pollPath(poll),
      // Link previews show the vote as it stands (the image refreshes every few minutes).
      image: absoluteUrl(pollImagePath(poll.id, "link", {})),
      jsonLd: [
        breadcrumbJsonLd([
          { name: "Awards polls", path: "/polls" },
          { name: award.name, path: awardPath(award.id) },
          { name: poll.category, path: pollPath(poll) },
        ]),
      ],
    });
    const { width, height } = POLL_IMAGE_SIZES.link;
    head.meta.push(
      { property: "og:image:width", content: String(width) },
      { property: "og:image:height", content: String(height) },
      {
        property: "og:image:alt",
        content: `${poll.question} How Reelcast readers are voting in ${poll.category}`,
      },
    );
    return head;
  },
  headers: () => edgeCacheHeaders(3600),
  component: CategoryPage,
});

function CategoryPage() {
  const { id, catalog } = Route.useLoaderData();
  const built = useMemo(() => buildCatalog(catalog), [catalog]);
  const poll = built.getPoll(id)!;
  return <CategoryPoll poll={poll} award={built.getAward(poll.award)!} />;
}
