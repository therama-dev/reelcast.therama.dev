import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LanguageFilter } from "@/components/LanguageFilter";
import { collectLanguages, Language, normalizeLanguage, normalizeLanguages } from "@/lib/languages";

describe("language normalization", () => {
  it("normalizes ISO codes and case variants to canonical Language enum names", () => {
    expect(normalizeLanguage("ml")).toBe(Language.MALAYALAM);
    expect(normalizeLanguage("TA")).toBe(Language.TAMIL);
    expect(normalizeLanguage("telugu")).toBe(Language.TELUGU);
    expect(normalizeLanguage("HINDI")).toBe(Language.HINDI);
    expect(normalizeLanguage("it")).toBe(Language.ITALIAN);
    expect(normalizeLanguage("af")).toBe(Language.AFRIKAANS);
    expect(normalizeLanguage("zh")).toBe(Language.CHINESE);
    expect(normalizeLanguage("Pan india languages")).toBeNull();
    expect(normalizeLanguage("Unknown")).toBeNull();
    expect(normalizeLanguage("")).toBeNull();
  });

  it("deduplicates aliases and orders major Indian languages and English first", () => {
    expect(normalizeLanguages(["ml", "Malayalam", "it", "Italian", "te", "Telugu", "Unknown"])).toEqual([
      Language.MALAYALAM,
      Language.ITALIAN,
      Language.TELUGU,
    ]);
    expect(
      collectLanguages([
        ["ko", "te"],
        ["ml", "hi"],
        ["ta", "en", "Pan-india"],
      ]),
    ).toEqual([
      Language.HINDI,
      Language.MALAYALAM,
      Language.TAMIL,
      Language.TELUGU,
      Language.ENGLISH,
      Language.KOREAN,
    ]);
  });
});

describe("LanguageFilter", () => {
  it("renders a dropdown select and triggers onChange", () => {
    const onChange = vi.fn();
    render(
      <LanguageFilter
        languages={[Language.HINDI, Language.MALAYALAM, Language.TAMIL, Language.TELUGU]}
        value={Language.MALAYALAM}
        onChange={onChange}
      />,
    );

    const trigger = screen.getByRole("combobox", { name: "Filter by language" });
    expect(trigger).toHaveTextContent(Language.MALAYALAM);

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("option", { name: Language.TAMIL }));
    expect(onChange).toHaveBeenCalledWith(Language.TAMIL);

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("option", { name: "All languages" }));
    expect(onChange).toHaveBeenCalledWith(undefined);
  });
});
