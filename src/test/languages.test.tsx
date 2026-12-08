import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LanguageFilter } from "@/components/LanguageFilter";
import { collectLanguages, normalizeLanguage, normalizeLanguages } from "@/lib/languages";

describe("language normalization", () => {
  it("normalizes ISO codes and case variants to display names", () => {
    expect(normalizeLanguage("ml")).toBe("Malayalam");
    expect(normalizeLanguage("TA")).toBe("Tamil");
    expect(normalizeLanguage("telugu")).toBe("Telugu");
    expect(normalizeLanguage("HINDI")).toBe("Hindi");
    expect(normalizeLanguage("")).toBeNull();
  });

  it("deduplicates and orders major Indian languages and English first", () => {
    expect(normalizeLanguages(["ml", "Malayalam", "te", "Telugu"])).toEqual([
      "Malayalam",
      "Telugu",
    ]);
    expect(
      collectLanguages([
        ["ko", "te"],
        ["ml", "hi"],
        ["ta", "en"],
      ]),
    ).toEqual(["Hindi", "Malayalam", "Tamil", "Telugu", "English", "Korean"]);
  });
});

describe("LanguageFilter", () => {
  it("renders language pills and triggers onChange", () => {
    const onChange = vi.fn();
    render(
      <LanguageFilter
        languages={["Hindi", "Malayalam", "Tamil", "Telugu"]}
        value="Malayalam"
        onChange={onChange}
      />,
    );

    const mlButton = screen.getByRole("button", { name: "Malayalam" });
    expect(mlButton).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Tamil" }));
    expect(onChange).toHaveBeenCalledWith("Tamil");

    fireEvent.click(screen.getByRole("button", { name: "All languages" }));
    expect(onChange).toHaveBeenCalledWith(undefined);
  });
});
