import { describe, expect, it } from "vitest";

import {
  OKLCH_SPACE,
  canParseColor,
  colorOperatorCandidates,
  colorOperatorDistribution,
  mutateColor,
  mutateOklch,
  normalizeCssColor,
  parseOklchColor,
  solveAxisStepForMagnitude,
  srgbDistance,
} from "../src/color";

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

  it("preserves alpha while mutating translucent colors", () => {
    const next = mutateColor("rgba(222, 100, 120, 0.25)", {
      operator: "lightness",
      amount: 0.02,
    });

    expect(next).toMatch(/^#[0-9a-f]{8}$/);
    expect(next?.slice(-2)).toBe("40");
  });

  it("rejects non-color values", () => {
    expect(mutateColor("inherit", { operator: "hue", amount: 10 })).toBeNull();
    expect(mutateColor("var(--text-normal)", { operator: "hue", amount: 10 })).toBeNull();
  });

  it("removes hue probability at zero chroma", () => {
    const color = parseOklchColor("#ffffff");
    expect(color).not.toBeNull();

    const probabilities = OKLCH_SPACE.operatorProbabilities(color!);
    expect(probabilities.hue).toBe(0);
    expect(probabilities.lightness).toBe(0.5);
    expect(probabilities.chroma).toBe(0.5);
  });

  it("creates a color and magnitude driven operator distribution", () => {
    const color = {
      mode: "oklch" as const,
      l: 0.5,
      c: 0.39,
      h: 120,
    };
    const candidates = colorOperatorCandidates(color, 0.05, {
      operators: ["chroma"],
    });
    const operation = colorOperatorDistribution(color, 0.05, {
      operators: ["chroma"],
    }).sample({ next: () => 0.5 });

    expect(candidates[0]?.domain.min).toBeCloseTo(-0.39);
    expect(candidates[0]?.domain.max).toBeCloseTo(0.01);
    expect(candidates[0]?.weight).toBeCloseTo(0.206325);
    expect(operation?.operator).toBe("chroma");
    expect(operation?.amount).toBeCloseTo(-0.02);
  });
});

describe("solveAxisStepForMagnitude", () => {
  it("finds a step whose sRGB displacement matches the target magnitude", () => {
    const color = parseOklchColor("#a6e3a1")!;
    for (const axis of ["lightness", "chroma", "hue"] as const) {
      const step = solveAxisStepForMagnitude(color, axis, 0.06);
      const moved = mutateOklch(color, { operator: axis, amount: step });
      expect(srgbDistance(color, moved)).toBeCloseTo(0.06, 3);
    }
  });

  it("respects the sign of the requested magnitude", () => {
    const color = parseOklchColor("#a6e3a1")!;
    expect(solveAxisStepForMagnitude(color, "lightness", 0.05)).toBeGreaterThan(0);
    expect(solveAxisStepForMagnitude(color, "lightness", -0.05)).toBeLessThan(0);
  });

  it("returns zero when the axis cannot move the colour", () => {
    // A neutral grey has no chroma, so a hue rotation leaves sRGB untouched.
    const grey = parseOklchColor("#808080")!;
    expect(solveAxisStepForMagnitude(grey, "hue", 0.1)).toBe(0);
  });

  it("returns zero for a non-positive magnitude", () => {
    const color = parseOklchColor("#a6e3a1")!;
    expect(solveAxisStepForMagnitude(color, "hue", 0)).toBe(0);
  });
});
