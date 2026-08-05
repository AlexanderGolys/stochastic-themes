import { describe, expect, it } from "vitest";

import { parseOklchColor, srgbDistance } from "../src/color";
import {
  SAMPLERS,
  describeDeformation,
  realizeDeformation,
  samplerEligibleGroups,
  type ColorField,
  type FieldGroup,
  type GroupMagnitudes,
} from "../src/deform";
import type { OperatorKind, SamplerSettings, TargetId } from "../src/types";

const settings: SamplerSettings = {
  active: "weightedJointGaussian",
  rgbStep: 0.08,
  jointScale: 2,
};

const constant = (value: number) => ({ next: () => value });

describe("samplerEligibleGroups", () => {
  it("matches the field projection available to samplers", () => {
    const visible = group("accent", 1, ["lightness"]);
    const zeroWeight = group("links", 0, ["lightness"]);
    const noColors = { ...group("code", 1, ["lightness"]), colors: [] };

    expect(samplerEligibleGroups(fieldOf([visible, zeroWeight, noColors]))).toEqual([
      visible,
    ]);
  });
});

describe("localRgbBall sampler", () => {
  it("stays inside the sRGB epsilon-ball regardless of draw", () => {
    const field = fieldOf([group("accent", 1, ["hue", "chroma", "lightness"])]);
    const magnitudes = SAMPLERS.localRgbBall.sample(field, settings, {
      next: () => Math.random(),
    });

    expect(magnitudes).not.toBeNull();
    const axes = magnitudes!.get("accent")!;
    const normSq = (["hue", "chroma", "lightness"] as OperatorKind[]).reduce(
      (sum, axis) => sum + (axes[axis] ?? 0) ** 2,
      0,
    );
    expect(Math.sqrt(normSq)).toBeLessThanOrEqual(settings.rgbStep + 1e-9);
  });
});

describe("weightedJointGaussian sampler", () => {
  it("moves groups of equal prominence by equal magnitudes", () => {
    const field = fieldOf([
      group("accent", 1, ["lightness"]),
      group("links", 1, ["lightness"]),
    ]);
    const magnitudes = SAMPLERS.weightedJointGaussian.sample(field, settings, constant(0.5));

    const accent = magnitudes!.get("accent")!.lightness!;
    const links = magnitudes!.get("links")!.lightness!;
    expect(Math.abs(accent)).toBeCloseTo(Math.abs(links), 10);
  });

  it("keeps a far-off-weight group nearly fixed while the primary moves", () => {
    const field = fieldOf([
      group("accent", 1, ["lightness"]),
      group("background", 100, ["lightness"]),
    ]);
    const magnitudes = SAMPLERS.weightedJointGaussian.sample(field, settings, constant(0.5));

    const accent = Math.abs(magnitudes!.get("accent")!.lightness!);
    const background = Math.abs(magnitudes!.get("background")!.lightness!);
    // With a constant draw the background (weight 100) is primary, so it moves
    // far more than the low-weight accent that sits at x = 100.
    expect(background).toBeGreaterThan(accent * 3);
  });

  it("ignores zero-weight groups", () => {
    const field = fieldOf([group("accent", 0, ["lightness"])]);
    expect(
      SAMPLERS.weightedJointGaussian.sample(field, settings, constant(0.5)),
    ).toBeNull();
  });
});

describe("realizeDeformation", () => {
  it("turns per-group magnitudes into a coherent overlay", () => {
    const field = fieldOf([
      group("accent", 1, ["lightness"]),
      group("links", 1, ["lightness"]),
    ]);
    const magnitudes: GroupMagnitudes = new Map([
      ["accent", { lightness: 0.05 }],
      ["links", { lightness: -0.05 }],
    ]);

    const realized = realizeDeformation(field, magnitudes);

    expect(realized.steps).toHaveLength(2);
    expect(Object.keys(realized.overlay).sort()).toEqual([
      "--accent",
      "--links",
    ]);
    for (const group of field.groups) {
      const variable = group.colors[0]!.variable;
      const before = parseOklchColor(realized.before[variable]!)!;
      const after = parseOklchColor(realized.overlay[variable]!)!;
      expect(srgbDistance(before, after)).toBeCloseTo(0.05, 2);
    }
  });
});

describe("describeDeformation", () => {
  it("summarises a single-group move", () => {
    expect(
      describeDeformation([
        { targetId: "accent", targetLabel: "Accent", axis: "hue", magnitude: 0.034 },
      ]),
    ).toBe("Accent · hue +3.4%");
  });

  it("summarises a multi-group move compactly", () => {
    expect(
      describeDeformation([
        { targetId: "accent", targetLabel: "Accent", axis: "hue", magnitude: 0.03 },
        { targetId: "links", targetLabel: "Links", axis: "lightness", magnitude: -0.02 },
      ]),
    ).toBe("Accent, Links · 2 moves");
  });
});

function group(
  id: TargetId,
  weight: number,
  operators: OperatorKind[],
  value = "#a6e3a1",
): FieldGroup {
  const color = parseOklchColor(value);
  if (!color) {
    throw new Error("fixture colour failed to parse");
  }

  return {
    target: {
      id,
      label: id.charAt(0).toUpperCase() + id.slice(1),
      variables: [`--${id}`],
      structural: true,
      fallbackProperty: "color",
      operators,
    },
    colors: [{ variable: `--${id}`, value, color }],
    weight,
  };
}

function fieldOf(groups: FieldGroup[]): ColorField {
  return { groups };
}
