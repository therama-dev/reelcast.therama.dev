import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ALL_VALUE = "__all__";

interface LanguageFilterProps {
  languages: string[];
  value: string;
  onChange: (lang: string | undefined) => void;
  className?: string;
}

export function LanguageFilter({
  languages,
  value,
  onChange,
  className,
}: LanguageFilterProps) {
  if (languages.length <= 1) return null;

  return (
    <Select
      value={value || ALL_VALUE}
      onValueChange={(next) => onChange(next === ALL_VALUE ? undefined : next)}
    >
      <SelectTrigger
        aria-label="Filter by language"
        className={className ?? "w-48 bg-card/60"}
      >
        <SelectValue placeholder="All languages" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_VALUE}>All languages</SelectItem>
        {languages.map((l) => (
          <SelectItem key={l} value={l}>
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
