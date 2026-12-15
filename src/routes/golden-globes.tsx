import { createFileRoute } from "@tanstack/react-router";
import { AwardsPage, awardsHead, validateAwardsSearch } from "@/components/AwardsPage";
import { awardArticlesQuery, awardEventQuery } from "@/lib/queries";

export const Route = createFileRoute("/golden-globes")({
  validateSearch: validateAwardsSearch,
  loaderDeps: ({ search }) => ({ title: search.title }),
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(awardEventQuery("golden-globes")),
      context.queryClient.ensureInfiniteQueryData(awardArticlesQuery("golden-globes", deps.title)),
    ]);
  },
  head: () => awardsHead("Golden Globes"),
  component: GoldenGlobesPage,
});

function GoldenGlobesPage() {
  const navigate = Route.useNavigate();
  return (
    <AwardsPage
      topic="golden-globes"
      name="Golden Globes"
      search={Route.useSearch()}
      onSearch={(next) => void navigate({ search: next, replace: true, resetScroll: false })}
    />
  );
}
