import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";

/**
 * A client-side link to an already-built path such as "/movie/27205-inception". The router matches it at run
 * time; the cast only skips compile-time route typing, which cannot know these dynamic paths.
 */
export function PathLink({
  to,
  className,
  children,
  title,
}: {
  to: string;
  className?: string;
  children: ReactNode;
  title?: string;
}) {
  return (
    <Link to={to as "/"} className={className} title={title}>
      {children}
    </Link>
  );
}
