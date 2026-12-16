import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getPoll } from "./polls";
import { pollPosters } from "./poll-posters.server";

/** Poster URLs for one poll's options, keyed by option id. */
export const getPollPosters = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ poll: z.string().regex(/^[a-z0-9-]{1,80}$/) }).parse(d))
  .handler(async ({ data }) => {
    const poll = getPoll(data.poll);
    return poll ? pollPosters(poll) : {};
  });
