import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getPoll } from "./polls";
import { pollPosters } from "./poll-posters.server";

/** Poster URLs for one poll's options, keyed by option id. */
export const getPollPosters = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ slug: z.string().regex(/^[a-z0-9-]{1,60}$/) }).parse(d))
  .handler(async ({ data }) => {
    const poll = getPoll(data.slug);
    return poll ? pollPosters(poll) : {};
  });
