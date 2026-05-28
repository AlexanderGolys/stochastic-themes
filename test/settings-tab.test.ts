import { describe, expect, it } from "vitest";

import { formatRadiusValue } from "../src/settings-format";

describe("formatRadiusValue", () => {
  it("formats hue radius as a percentage of the hue wheel", () => {
    expect(formatRadiusValue("hue", 18)).toBe("5.0% (18deg)");
  });

  it("formats chroma and lightness radii as domain-relative percentages", () => {
    expect(formatRadiusValue("chroma", 0.025)).toBe("6.3%");
    expect(formatRadiusValue("lightness", 0.02)).toBe("2.0%");
  });
});
