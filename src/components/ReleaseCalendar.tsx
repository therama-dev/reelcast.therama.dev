import { useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ChevronLeft, ChevronRight, ExternalLink, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Poster } from "@/components/Poster";
import { VideoPlayerDialog } from "@/components/VideoPlayerDialog";
import { FilmRatings } from "@/components/FilmRatings";
import { PathLink } from "@/components/seo/PathLink";
import type { FilmRatings as Ratings } from "@/lib/movies.types";
import { toKey, type CalView } from "@/lib/calendar-search";

export type CalEvent = {
  id: string;
  title: string;
  date: string;
  image?: string | null;
  meta: string;
  tags: string[];
  label: string;
  tone: "primary" | "accent" | "muted";
  link?: string | null;
  linkLabel?: string;
  trailerUrl?: string | null;
  sourceName?: string | null;
  evidence?: string | null;
  ratings?: Ratings | null;
  /** The title's own Reelcast page, when it has one. */
  pagePath?: string | null;
};

const toneChip: Record<CalEvent["tone"], string> = {
  primary: "bg-primary/15 text-primary border-primary/30",
  accent: "bg-accent/15 text-accent border-accent/30",
  muted: "bg-muted text-muted-foreground border-border",
};

type Props = {
  events: CalEvent[];
  view: CalView;
  date: Date;
  onChange: (next: { view?: CalView; date?: Date }) => void;
};

export function ReleaseCalendar({ events, view, date, onChange }: Props) {
  const [selected, setSelected] = useState<CalEvent | null>(null);
  const byDay = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    for (const e of events) {
      const list = m.get(e.date) ?? [];
      list.push(e);
      m.set(e.date, list);
    }
    return m;
  }, [events]);

  const step = (dir: 1 | -1) => {
    const d =
      view === "month"
        ? addMonths(date, dir)
        : view === "week"
          ? addWeeks(date, dir)
          : addDays(date, dir);
    onChange({ date: d });
  };

  const title =
    view === "month"
      ? format(date, "MMMM yyyy")
      : view === "week"
        ? `${format(startOfWeek(date), "d MMM")} – ${format(endOfWeek(date), "d MMM yyyy")}`
        : format(date, "EEEE, d MMMM yyyy");

  return (
    <div className="rounded-2xl border bg-card/60 shadow-elegant backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => onChange({ date: new Date() })}>
            Today
          </Button>
          <Button variant="ghost" size="icon" aria-label="Previous" onClick={() => step(-1)}>
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Next" onClick={() => step(1)}>
            <ChevronRight />
          </Button>
          <h2 className="font-display text-lg font-semibold sm:text-xl">{title}</h2>
        </div>
        <div className="flex rounded-lg border bg-background/60 p-1" role="tablist">
          {(["day", "week", "month"] as const).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={view === v}
              onClick={() => onChange({ view: v })}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium capitalize transition-colors",
                view === v
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      {view === "month" && (
        <MonthView
          date={date}
          byDay={byDay}
          onSelect={setSelected}
          onDay={(d) => onChange({ view: "day", date: d })}
        />
      )}
      {view === "week" && (
        <WeekView
          date={date}
          byDay={byDay}
          onSelect={setSelected}
          onDay={(d) => onChange({ view: "day", date: d })}
        />
      )}
      {view === "day" && <DayView events={byDay.get(toKey(date)) ?? []} onSelect={setSelected} />}

      <Dialog open={selected !== null} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-lg">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="font-display text-2xl">{selected.title}</DialogTitle>
                <DialogDescription>
                  {selected.label} · {format(parseISO(selected.date), "EEEE, d MMMM yyyy")}
                </DialogDescription>
              </DialogHeader>
              <div className="flex gap-4">
                {selected.image && (
                  <Poster
                    src={selected.image}
                    title={selected.title}
                    className="h-44 w-30 shrink-0 rounded-lg"
                  />
                )}
                <div className="min-w-0 space-y-3">
                  <p className="text-sm text-muted-foreground">{selected.meta}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selected.tags.map((t) => (
                      <Badge key={t} variant="secondary">
                        {t}
                      </Badge>
                    ))}
                  </div>
                  {selected.ratings && <FilmRatings ratings={selected.ratings} />}
                  {selected.evidence && (
                    <blockquote className="border-l-2 border-primary/50 pl-3 text-sm italic text-muted-foreground">
                      “{selected.evidence}”
                    </blockquote>
                  )}
                  {selected.sourceName && (
                    <p className="text-xs text-muted-foreground">
                      Reported by {selected.sourceName}
                    </p>
                  )}
                  {selected.trailerUrl && (
                    <VideoPlayerDialog
                      title={selected.title}
                      source={selected.trailerUrl}
                      trigger={
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                        >
                          Watch trailer <Play className="size-3.5" />
                        </button>
                      }
                    />
                  )}
                  {selected.pagePath && (
                    <PathLink
                      to={selected.pagePath}
                      className="flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                    >
                      Cast, details and where to watch →
                    </PathLink>
                  )}
                  {selected.link && (
                    <a
                      href={selected.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                    >
                      {selected.linkLabel ?? "Open"} <ExternalLink className="size-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

type ViewProps = {
  date: Date;
  byDay: Map<string, CalEvent[]>;
  onSelect: (e: CalEvent) => void;
  onDay: (d: Date) => void;
};

function Chip({ e, onSelect }: { e: CalEvent; onSelect: (e: CalEvent) => void }) {
  return (
    <button
      onClick={() => onSelect(e)}
      title={e.title}
      className={cn(
        "block w-full truncate rounded border px-1.5 py-0.5 text-left text-xs font-medium transition hover:brightness-125",
        toneChip[e.tone],
      )}
    >
      {e.title}
    </button>
  );
}

function MonthView({ date, byDay, onSelect, onDay }: ViewProps) {
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(date)),
    end: endOfWeek(endOfMonth(date)),
  });
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[720px] grid-cols-7">
        {days.slice(0, 7).map((d) => (
          <div
            key={`h${d.toISOString()}`}
            className="border-b px-2 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            {format(d, "EEE")}
          </div>
        ))}
        {days.map((d) => {
          const list = byDay.get(toKey(d)) ?? [];
          return (
            <div
              key={d.toISOString()}
              className={cn(
                "min-h-28 border-b border-r p-1.5",
                !isSameMonth(d, date) && "bg-background/40 opacity-50",
              )}
            >
              <button
                onClick={() => onDay(d)}
                className={cn(
                  "mb-1 flex size-7 items-center justify-center rounded-full text-xs font-semibold hover:bg-muted",
                  isToday(d) && "bg-primary text-primary-foreground hover:bg-primary",
                )}
              >
                {format(d, "d")}
              </button>
              <div className="space-y-1">
                {list.slice(0, 3).map((e) => (
                  <Chip key={e.id} e={e} onSelect={onSelect} />
                ))}
                {list.length > 3 && (
                  <button
                    onClick={() => onDay(d)}
                    className="px-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    +{list.length - 3} more
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WeekView({ date, byDay, onSelect, onDay }: ViewProps) {
  const days = eachDayOfInterval({ start: startOfWeek(date), end: endOfWeek(date) });
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[840px] grid-cols-7">
        {days.map((d) => {
          const list = byDay.get(toKey(d)) ?? [];
          return (
            <div key={d.toISOString()} className="min-h-96 border-r">
              <button
                onClick={() => onDay(d)}
                className="w-full border-b px-2 py-3 text-left hover:bg-muted/50"
              >
                <div className="text-xs uppercase tracking-wider text-muted-foreground">
                  {format(d, "EEE")}
                </div>
                <div
                  className={cn(
                    "font-display text-2xl font-semibold",
                    isToday(d) && "text-primary",
                  )}
                >
                  {format(d, "d")}
                </div>
              </button>
              <div className="space-y-2 p-2">
                {list.map((e) => (
                  <button
                    key={e.id}
                    onClick={() => onSelect(e)}
                    className={cn(
                      "w-full overflow-hidden rounded-lg border text-left transition hover:brightness-125",
                      toneChip[e.tone],
                    )}
                  >
                    {e.image && (
                      <Poster src={e.image} title={e.title} className="aspect-[2/3] w-full" />
                    )}
                    <div className="p-1.5 text-xs font-semibold leading-tight">{e.title}</div>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DayView({ events, onSelect }: { events: CalEvent[]; onSelect: (e: CalEvent) => void }) {
  if (events.length === 0)
    return <p className="p-12 text-center text-muted-foreground">Nothing releasing on this day.</p>;
  return (
    <div className="grid gap-3 p-4 sm:grid-cols-2">
      {events.map((e) => (
        <button
          key={e.id}
          onClick={() => onSelect(e)}
          className="flex gap-4 rounded-xl border bg-background/50 p-3 text-left transition hover:border-primary/50"
        >
          <Poster src={e.image} title={e.title} className="h-32 w-22 shrink-0 rounded-md" />
          <div className="min-w-0 space-y-2">
            <span
              className={cn(
                "inline-block rounded border px-1.5 py-0.5 text-xs font-medium",
                toneChip[e.tone],
              )}
            >
              {e.label}
            </span>
            <div className="font-display text-lg font-semibold leading-tight">{e.title}</div>
            <p className="text-sm text-muted-foreground">{e.meta}</p>
          </div>
        </button>
      ))}
    </div>
  );
}
