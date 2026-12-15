import { createFileRoute, type ErrorComponentProps } from "@tanstack/react-router";
import { BoxOfficeWidget } from "@/components/BoxOfficeWidget";
import { IndiaBoxOfficeWidgets } from "@/components/IndiaBoxOfficeWidgets";
import { boxOfficeChartQuery, indiaBoxOfficeChartQuery } from "@/lib/queries";

export const Route = createFileRoute("/box-office")({
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(indiaBoxOfficeChartQuery(25)),
      context.queryClient.ensureQueryData(boxOfficeChartQuery("domestic", 10)),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Box Office — Reelcast" },
      {
        name: "description",
        content: "Daily Indian theatrical collections and global weekend box office charts.",
      },
      { property: "og:title", content: "Box Office — Reelcast" },
      {
        property: "og:description",
        content: "Daily Indian theatrical collections and global weekend box office charts.",
      },
      { property: "og:image", content: "https://reelcast.therama.dev/fb_poster_v1.png" },
      { name: "twitter:image", content: "https://reelcast.therama.dev/fb_poster_v1.png" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BoxOfficePage,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <p className="p-12 text-center text-muted-foreground">
      {error instanceof Error ? error.message : "Something went wrong."}
    </p>
  ),
});

function BoxOfficePage() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <script
        async
        fetchPriority="high"
        data-cfasync="false"
        src="https://bancadeltempoidea.org/21/887ef85831396e240bf1ec2879c0877c"
      />
      <div id="container-887ef85831396e240bf1ec2879c0877c" />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">
            Collections &amp; charts
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Box Office
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Daily Indian theatrical collections and global weekend box office charts.
          </p>
        </div>
      </div>
      <div className="space-y-6">
        <IndiaBoxOfficeWidgets />
        <BoxOfficeWidget />
      </div>
    </main>
  );
}
