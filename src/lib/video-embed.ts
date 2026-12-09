const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const DAILYMOTION_ID = /^[A-Za-z0-9]+$/;

/** Build a provider's player URL from a video link. Feed URLs are never used as iframe sources directly. */
export function getVideoEmbedUrl(source: string): string | null {
  let url: URL;
  try {
    url = new URL(source);
  } catch {
    return null;
  }
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) {
    return null;
  }

  const path = url.pathname.replace(/\/$/, "");
  switch (url.hostname) {
    case "youtu.be":
    case "youtube.com":
    case "www.youtube.com":
    case "m.youtube.com":
    case "www.youtube-nocookie.com": {
      const id =
        url.hostname === "youtu.be"
          ? path.slice(1)
          : path === "/watch"
            ? url.searchParams.get("v")
            : /^\/(?:embed|shorts|live)\/([^/]+)$/.exec(path)?.[1];
      return id && YOUTUBE_ID.test(id)
        ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1`
        : null;
    }
    case "vimeo.com":
    case "www.vimeo.com":
    case "player.vimeo.com": {
      const video = /^\/(?:video\/)?(\d+)(?:\/([a-f0-9]+))?$/i.exec(path);
      if (!video) return null;
      const player = new URL(`https://player.vimeo.com/video/${video[1]}`);
      const hash = url.searchParams.get("h") ?? video[2];
      if (hash && /^[a-f0-9]+$/i.test(hash)) player.searchParams.set("h", hash);
      player.searchParams.set("autoplay", "1");
      return player.href;
    }
    case "dai.ly":
    case "dailymotion.com":
    case "www.dailymotion.com": {
      const id =
        url.hostname === "dai.ly"
          ? path.slice(1)
          : /^\/(?:embed\/)?video\/([A-Za-z0-9]+)(?:_[^/]+)?$/.exec(path)?.[1];
      return id && DAILYMOTION_ID.test(id)
        ? `https://www.dailymotion.com/embed/video/${id}?autoplay=1`
        : null;
    }
    case "geo.dailymotion.com": {
      const id = url.searchParams.get("video");
      if (!id || !DAILYMOTION_ID.test(id) || !/^\/player(?:\/[A-Za-z0-9]+)?\.html$/.test(path)) {
        return null;
      }
      return `https://geo.dailymotion.com${path}?video=${id}&autoplay=1`;
    }
    default:
      return null;
  }
}
