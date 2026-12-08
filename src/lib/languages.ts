export const Language = {
  HINDI: "Hindi",
  MALAYALAM: "Malayalam",
  TAMIL: "Tamil",
  TELUGU: "Telugu",
  KANNADA: "Kannada",
  ENGLISH: "English",
  MARATHI: "Marathi",
  BENGALI: "Bengali",
  PUNJABI: "Punjabi",
  GUJARATI: "Gujarati",
  ODIA: "Odia",
  BHOJPURI: "Bhojpuri",
  ASSAMESE: "Assamese",
  URDU: "Urdu",
  KOREAN: "Korean",
  JAPANESE: "Japanese",
  SPANISH: "Spanish",
  FRENCH: "French",
  GERMAN: "German",
  ITALIAN: "Italian",
  PORTUGUESE: "Portuguese",
  RUSSIAN: "Russian",
  ARABIC: "Arabic",
  CHINESE: "Chinese",
  THAI: "Thai",
  TURKISH: "Turkish",
  INDONESIAN: "Indonesian",
  DUTCH: "Dutch",
  POLISH: "Polish",
  SWEDISH: "Swedish",
  NORWEGIAN: "Norwegian",
  HUNGARIAN: "Hungarian",
  HEBREW: "Hebrew",
  AFRIKAANS: "Afrikaans",
  TAGALOG: "Tagalog",
} as const;

export type LanguageName = (typeof Language)[keyof typeof Language];

const LANGUAGE_MAP: Record<string, string> = {
  hi: Language.HINDI, hin: Language.HINDI, hindi: Language.HINDI,
  ml: Language.MALAYALAM, mal: Language.MALAYALAM, malayalam: Language.MALAYALAM,
  ta: Language.TAMIL, tam: Language.TAMIL, tamil: Language.TAMIL,
  te: Language.TELUGU, tel: Language.TELUGU, telugu: Language.TELUGU,
  kn: Language.KANNADA, kan: Language.KANNADA, kannada: Language.KANNADA,
  en: Language.ENGLISH, eng: Language.ENGLISH, english: Language.ENGLISH,
  mr: Language.MARATHI, mar: Language.MARATHI, marathi: Language.MARATHI,
  bn: Language.BENGALI, ben: Language.BENGALI, bengali: Language.BENGALI,
  pa: Language.PUNJABI, pun: Language.PUNJABI, pan: Language.PUNJABI, punjabi: Language.PUNJABI,
  gu: Language.GUJARATI, guj: Language.GUJARATI, gujarati: Language.GUJARATI,
  or: Language.ODIA, ori: Language.ODIA, odi: Language.ODIA, odia: Language.ODIA,
  bh: Language.BHOJPURI, bho: Language.BHOJPURI, bhojpuri: Language.BHOJPURI,
  as: Language.ASSAMESE, asm: Language.ASSAMESE, assamese: Language.ASSAMESE,
  ur: Language.URDU, urd: Language.URDU, urdu: Language.URDU,
  ko: Language.KOREAN, kor: Language.KOREAN, korean: Language.KOREAN,
  ja: Language.JAPANESE, jap: Language.JAPANESE, jpn: Language.JAPANESE, japanese: Language.JAPANESE,
  es: Language.SPANISH, spa: Language.SPANISH, spanish: Language.SPANISH,
  fr: Language.FRENCH, fre: Language.FRENCH, fra: Language.FRENCH, french: Language.FRENCH,
  de: Language.GERMAN, ger: Language.GERMAN, deu: Language.GERMAN, german: Language.GERMAN,
  it: Language.ITALIAN, ita: Language.ITALIAN, italian: Language.ITALIAN,
  pt: Language.PORTUGUESE, por: Language.PORTUGUESE, portuguese: Language.PORTUGUESE,
  ru: Language.RUSSIAN, rus: Language.RUSSIAN, russian: Language.RUSSIAN,
  ar: Language.ARABIC, ara: Language.ARABIC, arabic: Language.ARABIC,
  zh: Language.CHINESE, chi: Language.CHINESE, zho: Language.CHINESE, chinese: Language.CHINESE,
  th: Language.THAI, tha: Language.THAI, thai: Language.THAI,
  tr: Language.TURKISH, tur: Language.TURKISH, turkish: Language.TURKISH,
  id: Language.INDONESIAN, ind: Language.INDONESIAN, indonesian: Language.INDONESIAN,
  nl: Language.DUTCH, dut: Language.DUTCH, nld: Language.DUTCH, dutch: Language.DUTCH,
  pl: Language.POLISH, pol: Language.POLISH, polish: Language.POLISH,
  sv: Language.SWEDISH, swe: Language.SWEDISH, swedish: Language.SWEDISH,
  no: Language.NORWEGIAN, nor: Language.NORWEGIAN, norwegian: Language.NORWEGIAN,
  hu: Language.HUNGARIAN, hun: Language.HUNGARIAN, hungarian: Language.HUNGARIAN,
  he: Language.HEBREW, heb: Language.HEBREW, hebrew: Language.HEBREW,
  af: Language.AFRIKAANS, afr: Language.AFRIKAANS, afrikaans: Language.AFRIKAANS,
  tl: Language.TAGALOG, tgl: Language.TAGALOG, tag: Language.TAGALOG, tagalog: Language.TAGALOG,
};

const IGNORED_LANGUAGES = new Set([
  "unknown",
  "n/a",
  "na",
  "none",
  "null",
  "other",
  "various",
  "all",
  "pan india",
  "pan-india",
  "pan india languages",
  "multilingual",
  "multi-language",
  "multi language",
]);

const intlDisplayNames =
  typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["en"], { type: "language" })
    : null;

const PRIORITY_ORDER: string[] = [
  Language.HINDI,
  Language.MALAYALAM,
  Language.TAMIL,
  Language.TELUGU,
  Language.KANNADA,
  Language.ENGLISH,
];

/** Normalize ISO codes ("ml", "it") and case variants ("TELUGU") to canonical Language enum names. */
export function normalizeLanguage(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  if (!trimmed || IGNORED_LANGUAGES.has(lower)) return null;

  const mapped = LANGUAGE_MAP[lower];
  if (mapped) return mapped;

  if (lower.length === 2) {
    const intlName = intlDisplayNames?.of(lower);
    if (intlName && intlName.toLowerCase() !== lower) {
      return intlName.charAt(0).toUpperCase() + intlName.slice(1);
    }
    return null;
  }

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
