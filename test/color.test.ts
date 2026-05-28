import { describe, expect, it } from "vitest";

import { canParseColor, mutateColor, normalizeCssColor } from "../src/color";

describe("color helpers", () => {
  it("normalizes raw RGB triplets from CSS variables", () => {
    expect(normalizeCssColor("166, 227, 161")).toBe("rgb(166, 227, 161)");
    expect(canParseColor("166, 227, 161")).toBe(true);
  });

  it("mutates colors to hex values", () => {
    const next = mutateColor("#a6e3a1", {
      operator: "lightness",
      amount: -0.02,
    });

    expect(next).toMatch(/^#[0-9a-f]{6}$/);
    expect(next).not.toBe("#a6e3a1");
  });

  it("rejects non-color values", () => {
    expect(mutateColor("inherit", { operator: "hue", amount: 10 })).toBeNull();
    expect(mutateColor("var(--text-normal)", { operator: "hue", amount: 10 })).toBeNull();
  });
});

