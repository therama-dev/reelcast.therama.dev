import type { ReactNode } from "react";

export type BodyBlock = { kind: "h2" | "h3" | "p"; text: string } | { kind: "ul"; items: string[] };

/**
 * Splits an editorial body into headings, paragraphs and bullet lists.
 * Supports only `## `, `### ` and `- ` lines; everything else stays plain text. Nothing is parsed as HTML or as a
 * link, and React escapes every string, so a body cannot inject markup.
 */
export function parseArticleBody(body: string): BodyBlock[] {
  const blocks: BodyBlock[] = [];
  let paragraph: string[] = [];
  let list: string[] | null = null;
  const flush = () => {
    if (paragraph.length) blocks.push({ kind: "p", text: paragraph.join("\n") });
    paragraph = [];
    if (list) blocks.push({ kind: "ul", items: list });
    list = null;
  };
  for (const raw of body.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    const heading = /^(#{2,3})\s+(.+)$/.exec(line);
    const bullet = /^[-*]\s+(.+)$/.exec(line);
    if (!line.trim()) {
      flush();
    } else if (heading) {
      flush();
      blocks.push({
        kind: heading[1] === "##" ? "h2" : "h3",
        text: stripEmphasis(heading[2]!.trim()),
      });
    } else if (bullet) {
      if (paragraph.length) {
        blocks.push({ kind: "p", text: paragraph.join("\n") });
        paragraph = [];
      }
      (list ??= []).push(bullet[1]!.trim());
    } else {
      if (list) {
        blocks.push({ kind: "ul", items: list });
        list = null;
      }
      paragraph.push(line);
    }
  }
  flush();
  return blocks;
}

/** Drops Markdown emphasis markers a writer may leave in a heading; the heading style already carries weight. */
const stripEmphasis = (text: string) =>
  text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1");

/** Bold `**text**` inside a paragraph or list item, as React elements. Anything else is literal text. */
function inline(text: string): ReactNode[] {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((part, i) =>
      /^\*\*[^*]+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : part,
    );
}

export function ArticleBody({ body }: { body: string }) {
  return (
    <div className="space-y-4 leading-relaxed" data-testid="article-body">
      {parseArticleBody(body).map((block, i) => {
        switch (block.kind) {
          case "h2":
            return (
              <h2 key={i} className="pt-2 font-display text-xl font-semibold">
                {block.text}
              </h2>
            );
          case "h3":
            return (
              <h3 key={i} className="pt-1 text-lg font-semibold">
                {block.text}
              </h3>
            );
          case "ul":
            return (
              <ul key={i} className="list-disc space-y-1 pl-5">
                {block.items.map((item, j) => (
                  <li key={j}>{inline(item)}</li>
                ))}
              </ul>
            );
          default:
            return (
              <p key={i} className="whitespace-pre-line">
                {inline(block.text)}
              </p>
            );
        }
      })}
    </div>
  );
}
