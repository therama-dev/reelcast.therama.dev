import { createFileRoute, notFound } from "@tanstack/react-router";
import { PollView } from "@/components/polls/PollView";
import { POLL_EVENT, POLL_IMAGE_SIZES, getPoll, pollImagePath, pollPath } from "@/lib/polls";
import { getPollPosters } from "@/lib/polls.functions";
import { absoluteUrl, breadcrumbJsonLd, edgeCacheHeaders, pageHead } from "@/lib/seo";

export const Route = createFileRoute("/polls/$slug")({
  loader: async ({ params }) => {
    const poll = getPoll(params.slug);
    if (!poll) throw notFound();
    // Posters are decoration: a slow lookup leaves title cards rather than holding the page.
    const posters = await getPollPosters({ data: { slug: poll.slug } }).catch(() => ({}));
    return { slug: poll.slug, posters: posters as Record<string, string | null> };
  },
  head: ({ loaderData }) => {
    const poll = loaderData ? getPoll(loaderData.slug) : null;
    if (!poll) return {};
    const shown = poll.options
      .slice(0, 3)
      .map((o) => o.label)
      .join(", ");
    const head = pageHead({
      title: `${poll.question} ${POLL_EVENT} ${poll.category} poll`,
      description: `Vote for your pick from the ${poll.options.length} titles on the ${POLL_EVENT} ${poll.category} shortlist, including ${shown}, and see how other readers voted.`,
      path: pollPath(poll.slug),
      image: absoluteUrl(pollImagePath(poll.slug)),
      jsonLd: [
        breadcrumbJsonLd([
          { name: "Oscar polls", path: "/polls" },
          { name: poll.category, path: pollPath(poll.slug) },
        ]),
      ],
    });
    const { width, height } = POLL_IMAGE_SIZES.link;
    head.meta.push(
      { property: "og:image:width", content: String(width) },
      { property: "og:image:height", content: String(height) },
      {
        property: "og:image:alt",
        content: `${poll.question} Reelcast poll with the ${poll.category} shortlist posters`,
      },
    );
    return head;
  },
  headers: () => edgeCacheHeaders(3600),
  component: PollRoutePage,
});

function PollRoutePage() {
  const { slug, posters } = Route.useLoaderData();
  const poll = getPoll(slug)!;
  return <PollView poll={poll} posters={posters} />;
}
