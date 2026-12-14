import { z } from "zod";

export const publicReactions = ["like", "excited", "useful", "wow", "dislike"] as const;
export const reactions = publicReactions;
export const reactionType = z.enum(reactions);
export const reactionSurface = z.enum(["article", "card"]);
export type Reaction = z.infer<typeof reactionType>;
export type ReactionSurface = z.infer<typeof reactionSurface>;
export type PublicReaction = (typeof publicReactions)[number];

const count = z.number().int().nonnegative();
export const reactionSummary = z.object({
  id: z.guid(),
  myReaction: reactionType.nullable(),
  counts: z.object({ like: count, excited: count, useful: count, wow: count, dislike: count }),
  total: count,
});
export type ReactionSummary = z.infer<typeof reactionSummary>;

export const reactionBatch = z.object({ data: z.array(reactionSummary) });
