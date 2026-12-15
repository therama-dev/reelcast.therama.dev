import { createFileRoute } from "@tanstack/react-router";
import { AwardsPage, awardsHead, validateAwardsSearch } from "@/components/AwardsPage";
import { awardArticlesQuery, awardEventQuery } from "@/lib/queries";

export const Route = createFileRoute("/oscars")({
  validateSearch: validateAwardsSearch,
  loaderDeps: ({ search }) => ({ title: search.title }),
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(awardEventQuery("oscars")),
      context.queryClient.ensureInfiniteQueryData(awardArticlesQuery("oscars", deps.title)),
    ]);
  },
  head: () => awardsHead("Oscars"),
  component: OscarsPage,
});

function OscarsPage() {
  const navigate = Route.useNavigate();
  return (
    <AwardsPage
      topic="oscars"
      name="Oscars"
      search={Route.useSearch()}
      onSearch={(next) => void navigate({ search: next, replace: true, resetScroll: false })}
    />
  );
}
