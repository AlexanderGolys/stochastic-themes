import { describe, expect, it } from "vitest";

import { formatRadiusValue, formatSignedRadiusValue } from "../src/settings-format";

describe("formatRadiusValue", () => {
  it("formats hue radius as a percentage of the hue wheel", () => {
    expect(formatRadiusValue("hue", 18)).toBe("5.0%");
  });

  it("formats chroma and lightness radii as domain-relative percentages", () => {
    expect(formatRadiusValue("chroma", 0.025)).toBe("6.3%");
    expect(formatRadiusValue("lightness", 0.02)).toBe("2.0%");
  });

  it("formats signed radii consistently", () => {
    expect(formatSignedRadiusValue("hue", 18)).toBe("+5.0%");
    expect(formatSignedRadiusValue("lightness", -0.02)).toBe("-2.0%");
  });
});
