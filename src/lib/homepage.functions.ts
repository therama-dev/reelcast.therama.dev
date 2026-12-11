import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { apiGet } from "./movies.server";
import type { HomepageContent } from "./homepage";

const getHomepage = createServerFn({ method: "GET" }).handler(
  () => apiGet<HomepageContent & { version: number }>("/api/v1/homepage", {}, 3500),
);

export const homepageQuery = () => queryOptions({
  queryKey: ["homepage-layout"],
  queryFn: () => getHomepage(),
  retry: false,
  staleTime: 10_000,
});
