import { useState, type ReactElement } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { getVideoEmbedUrl } from "@/lib/video-embed";

export function VideoPlayerDialog({
  title,
  source,
  trigger,
}: {
  title: string;
  source: string;
  trigger: ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const src = getVideoEmbedUrl(source);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="w-[calc(100%-1.5rem)] max-w-4xl gap-3 rounded-lg p-4">
        <DialogTitle className="pr-8 leading-snug">{title}</DialogTitle>
        <DialogDescription className={src ? "sr-only" : undefined}>
          {src ? "Embedded video player" : "This video is unavailable for in-app playback."}
        </DialogDescription>
        {open && src && (
          <iframe
            src={src}
            title={title}
            className="aspect-video min-h-[200px] max-h-[70dvh] w-full rounded-md bg-black"
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation"
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
