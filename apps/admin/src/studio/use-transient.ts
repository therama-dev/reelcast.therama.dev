import { useEffect, useState } from "react";

/** A message that clears itself, so an old error does not sit on the page after the admin has moved on. */
export function useTransient(ms = 10_000) {
  const [message, setMessage] = useState<string>();
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(undefined), ms);
    return () => clearTimeout(timer);
  }, [message, ms]);
  return [message, setMessage] as const;
}
