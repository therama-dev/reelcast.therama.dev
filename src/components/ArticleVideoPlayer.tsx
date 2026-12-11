import { useState, type Ref } from "react";

type VideoMedia = {
  videoUrl: string;
  posterUrl?: string;
  captionsUrl: string;
  transcript: string;
  language: string;
};

export function ArticleVideoPlayer({ media, videoRef, onPlaying }: {
  media: VideoMedia; videoRef?: Ref<HTMLVideoElement>; onPlaying?: () => void;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <section aria-label="ReelCast video" className="mt-6 space-y-3 rounded-lg border bg-card p-4 sm:p-5">
      <h2 className="font-display text-xl font-semibold">Watch the ReelCast video</h2>
      <video ref={videoRef} aria-label="ReelCast video player" className="mx-auto block aspect-[9/16] w-full max-w-xs rounded-lg bg-black object-contain"
        crossOrigin="anonymous" controls playsInline preload="none" poster={media.posterUrl}
        src={media.videoUrl} onPlaying={() => { setFailed(false); onPlaying?.(); }} onError={() => setFailed(true)}>
        <track kind="captions" src={media.captionsUrl} srcLang={media.language}
          label={media.language === "en" ? "English" : media.language} />
      </video>
      {failed && <p role="status" className="text-sm text-muted-foreground">The video is temporarily unavailable.</p>}
      <details className="rounded-md border px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium">Read the video transcript</summary>
        <p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{media.transcript}</p>
      </details>
    </section>
  );
}
