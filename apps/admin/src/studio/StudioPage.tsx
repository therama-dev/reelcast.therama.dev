import type { ReactNode } from "react";

/** The same page frame the other admin pages use, so Studio is not flush against the screen edge. */
export function StudioPage({ children }: { children: ReactNode }) {
  return <main className="mx-auto grid max-w-6xl gap-6 px-4 py-7 sm:px-6">{children}</main>;
}
