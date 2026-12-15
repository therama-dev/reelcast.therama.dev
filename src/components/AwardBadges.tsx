import { Award } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import type { AwardTopic } from "@/lib/movies.types";

const LABELS: Record<AwardTopic, string> = { oscars: "Oscars", "golden-globes": "Golden Globes" };

/** Awards tags on an article; each opens that season's page, above the card's stretched link. */
export function AwardBadges({ tags }: { tags?: AwardTopic[] | undefined }) {
  return tags?.map((tag) => (
    <Link key={tag} to={`/${tag}`} className="relative z-10">
      <Badge variant="secondary" className="gap-1 hover:bg-secondary/60">
        <Award className="size-3" aria-hidden="true" />
        {LABELS[tag]}
      </Badge>
    </Link>
  ));
}
