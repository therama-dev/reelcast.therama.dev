import { useState } from "react";
import { Check, ChevronDown, MapPin } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { City } from "@/lib/movies.types";

const STANDARD_CITIES = new Set(["bengaluru", "chennai", "delhi", "hyderabad", "kochi", "mumbai"]);

const cityButton = "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors";
const selectedButton = "border-primary bg-primary text-primary-foreground";
const unselectedButton = "bg-card/60 text-muted-foreground hover:text-foreground";

export function CityPicker({
  cities,
  value,
  onChange,
}: {
  cities: City[];
  value: string;
  onChange: (slug: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const standard = cities.filter((city) => STANDARD_CITIES.has(city.slug));
  const more = cities
    .filter((city) => !STANDARD_CITIES.has(city.slug))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
  const selected = more.find((city) => city.slug === value);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <MapPin aria-hidden="true" className="size-4 text-primary" />
      {standard.map((city) => (
        <button
          key={city.slug}
          type="button"
          onClick={() => onChange(city.slug)}
          aria-pressed={value === city.slug}
          className={cn(cityButton, value === city.slug ? selectedButton : unselectedButton)}
        >
          {city.name}
        </button>
      ))}
      {more.length > 0 && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger
            aria-label={selected ? "More cities, selected " + selected.name : "More cities"}
            className={cn(
              cityButton,
              "inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
              selected ? selectedButton : unselectedButton,
            )}
          >
            {selected?.name ?? "More cities"}
            <ChevronDown
              aria-hidden="true"
              className={cn(
                "size-4 transition-transform motion-reduce:transition-none",
                open && "rotate-180",
              )}
            />
          </PopoverTrigger>
          <PopoverContent
            align="start"
            sideOffset={8}
            aria-label="More cities"
            className="w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border-border bg-background p-0 text-foreground shadow-xl shadow-background/60"
          >
            <Command
              label="Search other cities"
              className="bg-transparent bg-gradient-hero text-foreground [&_[cmdk-input-wrapper]]:border-border [&_[cmdk-input-wrapper]]:bg-card/70"
            >
              <CommandInput placeholder="Search cities…" className="h-11" />
              <CommandList className="max-h-[min(320px,50dvh,calc(var(--radix-popover-content-available-height)_-_3rem))] p-1.5">
                <CommandEmpty>No cities found.</CommandEmpty>
                {more.map((city) => (
                  <CommandItem
                    key={city.slug}
                    value={city.slug}
                    keywords={[city.name]}
                    className={cn(
                      "cursor-pointer rounded-lg px-3 py-2 data-[selected=true]:bg-primary/15 data-[selected=true]:text-foreground",
                      value === city.slug && "bg-primary/10 text-primary",
                    )}
                    onSelect={() => {
                      setOpen(false);
                      onChange(city.slug);
                    }}
                  >
                    {city.name}
                    {value === city.slug && (
                      <Check aria-hidden="true" className="ml-auto text-primary" />
                    )}
                  </CommandItem>
                ))}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
