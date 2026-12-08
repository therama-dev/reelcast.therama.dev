import { cn } from "@/lib/utils";

interface LanguageFilterProps {
  languages: string[];
  value: string;
  onChange: (lang: string | undefined) => void;
  tone?: "primary" | "accent";
}

export function LanguageFilter({
  languages,
  value,
  onChange,
  tone = "primary",
}: LanguageFilterProps) {
  if (languages.length <= 1) return null;

  const activeCls =
    tone === "accent"
      ? "border-accent bg-accent text-accent-foreground"
      : "bg-secondary font-semibold text-foreground";

  return (
    <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filter by language">
      {["", ...languages].map((l) => (
        <button
          key={l || "all"}
          onClick={() => onChange(l || undefined)}
          aria-pressed={value === l}
          className={cn(
            "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
            value === l
              ? activeCls
              : "bg-card/60 text-muted-foreground hover:text-foreground",
          )}
        >
          {l || "All languages"}
        </button>
      ))}
    </div>
  );
}
