const LANGUAGE_MAP: Record<string, string> = {
  hi: "Hindi",
  hin: "Hindi",
  hindi: "Hindi",
  ml: "Malayalam",
  mal: "Malayalam",
  malayalam: "Malayalam",
  ta: "Tamil",
  tam: "Tamil",
  tamil: "Tamil",
  te: "Telugu",
  tel: "Telugu",
  telugu: "Telugu",
  kn: "Kannada",
  kan: "Kannada",
  kannada: "Kannada",
  en: "English",
  eng: "English",
  english: "English",
  mr: "Marathi",
  mar: "Marathi",
  marathi: "Marathi",
  bn: "Bengali",
  ben: "Bengali",
  bengali: "Bengali",
  pa: "Punjabi",
  pun: "Punjabi",
  punjabi: "Punjabi",
  gu: "Gujarati",
  guj: "Gujarati",
  gujarati: "Gujarati",
  or: "Odia",
  ori: "Odia",
  odi: "Odia",
  odia: "Odia",
  bh: "Bhojpuri",
  bho: "Bhojpuri",
  bhojpuri: "Bhojpuri",
  ko: "Korean",
  kor: "Korean",
  korean: "Korean",
  ja: "Japanese",
  jap: "Japanese",
  japanese: "Japanese",
  es: "Spanish",
  spa: "Spanish",
  spanish: "Spanish",
  fr: "French",
  fre: "French",
  french: "French",
};

const PRIORITY_ORDER = ["Hindi", "Malayalam", "Tamil", "Telugu", "Kannada", "English"];

/** Normalize ISO codes ("ml") and case variants ("TELUGU") to display names ("Malayalam", "Telugu"). */
export function normalizeLanguage(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const mapped = LANGUAGE_MAP[trimmed.toLowerCase()];
  if (mapped) return mapped;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}

/** Normalize and deduplicate a list of language codes/names. */
export function normalizeLanguages(langs: readonly (string | null | undefined)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const l of langs) {
    const norm = normalizeLanguage(l);
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      out.push(norm);
    }
  }
  return out;
}

/** Collect unique normalized languages, ordering major Indian languages and English first. */
export function collectLanguages(lists: readonly (readonly string[])[]): string[] {
  const set = new Set<string>();
  for (const langs of lists) {
    for (const l of normalizeLanguages(langs)) set.add(l);
  }
  return [...set].sort((a, b) => {
    const ia = PRIORITY_ORDER.indexOf(a);
    const ib = PRIORITY_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}
