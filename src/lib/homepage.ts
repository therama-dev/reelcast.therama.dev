import type { Announcement } from "./movies.types";

export const homepageTopics = [
  { id: "all", label: "Latest articles" },
  { id: "featured", label: "Featured" },
  { id: "ott", label: "OTT & Streaming" },
  { id: "theatrical", label: "Theatrical" },
  { id: "media", label: "Trailers, Teasers & Posters" },
  { id: "casting", label: "Casting & News" },
] as const;

type BaseSection = { id: string; title: string; hidden: boolean };
type Topic = typeof homepageTopics[number]["id"];
export type HomepageSection = BaseSection & (
  | { kind: "articles" }
  | { kind: "spotlight" }
  | { kind: "topic"; topic: Topic; limit: number }
  | { kind: "curated"; articleIds: string[] }
  | { kind: "releases"; limit: number }
  | { kind: "text"; body: string; link: { label: string; url: string } | null }
);
export type HomepageCard = { id: string; title: string; detail: string; imageUrl: string | null };
type CuratedContent = Omit<Extract<HomepageSection, { kind: "curated" }>, "articleIds">;
export type HomepageContent = {
  sections: ((HomepageSection | CuratedContent) & { cards?: HomepageCard[]; stories?: Announcement[]; missingCount?: number })[];
  unavailable: string[];
};
