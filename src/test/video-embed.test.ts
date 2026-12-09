import { describe, expect, it } from "vitest";
import { getVideoEmbedUrl } from "@/lib/video-embed";

describe("getVideoEmbedUrl", () => {
  it.each([
    ["https://www.youtube.com/watch?v=0PT0kKtYqvg", "https://www.youtube-nocookie.com/embed/0PT0kKtYqvg?autoplay=1&playsinline=1"],
    ["https://youtu.be/0PT0kKtYqvg?si=ignored", "https://www.youtube-nocookie.com/embed/0PT0kKtYqvg?autoplay=1&playsinline=1"],
    ["https://vimeo.com/123456/abc123", "https://player.vimeo.com/video/123456?h=abc123&autoplay=1"],
    ["https://www.dailymotion.com/video/x8abc", "https://www.dailymotion.com/embed/video/x8abc?autoplay=1"],
    ["https://geo.dailymotion.com/player/abc123.html?video=x8abc", "https://geo.dailymotion.com/player/abc123.html?video=x8abc&autoplay=1"],
  ])("maps %s to its embed player", (source, embed) => {
    expect(getVideoEmbedUrl(source)).toBe(embed);
  });

  it.each([
    "https://www.youtube.com.example.org/watch?v=0PT0kKtYqvg",
    "https://www.youtube.com/watch?v=0PT0kKtYqvg%2F",
    "https://www.youtube.com/channel/0PT0kKtYqvg",
    "https://name@www.youtube.com/watch?v=0PT0kKtYqvg",
    "javascript:alert(1)",
    "https://publisher.example/article",
  ])("ignores unsupported or malformed URLs (%s)", (source) => {
    expect(getVideoEmbedUrl(source)).toBeNull();
  });
});
