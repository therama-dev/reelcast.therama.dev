import { Button } from "@/components/ui/button";
import { Download, ExternalLink } from "lucide-react";

function caption(title: string) {
  const clean = title.replace(/\s+/gu, " ").trim();
  // Leave room for a link even when X counts every caption character twice.
  const segments = new Intl.Segmenter().segment(clean);
  let end = 0;
  for (const { index, segment } of segments) {
    if (index + segment.length > 126) break;
    end = index + segment.length;
  }
  return end < clean.length ? clean.slice(0, end).trimEnd() + "…" : clean;
}

export function XComposerLink({
  title,
  articleId,
  downloadImage = false,
  video = false,
}: {
  title: string;
  articleId?: string;
  downloadImage?: boolean;
  video?: boolean;
}) {
  const params = new URLSearchParams({ text: caption(title) });
  const articlePath = articleId ? "/api/v2/editorial/articles/" + encodeURIComponent(articleId) : null;
  if (articlePath && video) params.set("format", "video");
  const endpoint = articlePath ? articlePath + "/x-compose" : "https://x.com/intent/tweet";

  return (
    <>
      {downloadImage && articlePath && (
        <Button size="sm" variant="outline" asChild>
          <a href={articlePath + "/share-image"} download>
            <Download className="size-3.5" aria-hidden="true" /> Download article image
          </a>
        </Button>
      )}
      <Button size="sm" variant="outline" asChild>
        <a href={endpoint + "?" + params} target="_blank" rel="noopener noreferrer">
          <ExternalLink className="size-3.5" aria-hidden="true" /> Open X composer
        </a>
      </Button>
    </>
  );
}
