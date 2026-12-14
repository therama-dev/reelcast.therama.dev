import type { ReactNode } from "react";
import type { HomepageCard, HomepageContent, HomepageSection } from "@/lib/homepage";
import { FeaturedCarousel } from "@/components/NewsTileFeed";
import { PostReactions } from "@/components/PostReactions";
import { cn } from "@/lib/utils";

function ContentCard({ card, href, prominent }: { card: HomepageCard; href?: string; prominent: boolean }) {
  const contents = (
    <>
      {card.imageUrl && (
        <img src={card.imageUrl} alt="" loading="lazy"
          className={cn("w-full bg-muted object-cover", prominent ? "aspect-[16/7]" : "aspect-video")} />
      )}
      <div className="space-y-1 p-3">
        <h3 className={cn("break-words font-semibold", prominent && "text-lg")}>{card.title}</h3>
        <p className="text-xs text-muted-foreground">{card.detail}</p>
      </div>
    </>
  );

  return (
    <div className="h-full overflow-hidden rounded-lg border bg-card">
      {href ? <a href={href} className="block hover:text-primary">{contents}</a> : contents}
      {href?.startsWith("/article/") && <PostReactions articleId={card.id} className="mx-3 mb-2" />}
    </div>
  );
}

export function HomepageSections({ content, preview = false, renderArticles }: {
  content: HomepageContent;
  preview?: boolean;
  renderArticles?: (section: HomepageSection & { kind: "articles" }) => ReactNode;
}) {
  return (
    <div className="@container space-y-8">
      {content.sections.filter((section) => !section.hidden).map((section) => {
        const unavailable = content.unavailable.includes(section.id);
        if (section.kind === "articles" && renderArticles) {
          return <section key={section.id}>{renderArticles(section)}</section>;
        }
        const cards = section.cards ?? [];
        const stories = section.stories ?? [];
        if (!preview && (unavailable || (!cards.length && !stories.length && section.kind !== "text"))) return null;

        return (
          <section key={section.id} aria-labelledby={`home-section-${section.id}`} className="space-y-3">
            <h2 id={`home-section-${section.id}`} className="font-display text-2xl font-semibold">{section.title}</h2>
            {section.kind === "text" ? (
              <div className="space-y-3 rounded-lg border bg-card p-4">
                {section.body && <p className="whitespace-pre-wrap break-words">{section.body}</p>}
                {section.link && (preview ? <span className="text-primary underline">{section.link.label}</span>
                  : <a className="text-primary underline" href={section.link.url} rel="noreferrer">{section.link.label}</a>)}
              </div>
            ) : section.kind === "spotlight" ? (
              <FeaturedCarousel key={stories[0]?.id} stories={stories} preview={preview} />
            ) : (
              <div className="grid gap-3 @sm:grid-cols-2 @3xl:grid-cols-3">
                {cards.map((card, index) => {
                  const prominent = index === 0 && section.kind === "curated";
                  const href = section.kind === "releases" ? "/ott" : "/article/" + card.id;
                  return (
                    <div key={card.id} className={prominent ? "@sm:col-span-2" : undefined}>
                      <ContentCard card={card} prominent={prominent} {...(!preview && { href })} />
                    </div>
                  );
                })}
              </div>
            )}
            {preview && unavailable && <p className="text-sm text-destructive">This section’s data could not be loaded.</p>}
            {preview && !unavailable && section.kind !== "text" && !cards.length && !stories.length && (
              <p className="text-sm text-muted-foreground">No published items for this section.</p>
            )}
            {preview && Boolean(section.missingCount) && (
              <p className="text-sm text-muted-foreground">{section.missingCount} curated articles are unavailable or unpublished.</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
