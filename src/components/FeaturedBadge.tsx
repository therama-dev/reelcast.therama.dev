import { Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function FeaturedBadge() {
  return (
    <Badge variant="secondary" className="gap-1 bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100">
      <Sparkles className="size-3" aria-hidden="true" />
      Featured
    </Badge>
  );
}
