import { describe, expect, it } from "vitest";

import { parseOklchColor, srgbDistance } from "../src/color";
import type { ColorField } from "../src/deform";
import {
  acceptProposal,
  acceptVisibleState,
  createProposalFromField,
  samplingTargetStatuses,
  undoLastAccepted,
} from "../src/engine";
import { DEFAULT_SETTINGS } from "../src/settings";
import type { OperatorKind, PluginSettings, Proposal } from "../src/types";

const settings: PluginSettings = {
  ...DEFAULT_SETTINGS,
  sampler: { active: "singleAxis", rgbStep: 0.08, jointScale: 2 },
};

describe("engine", () => {
  it("creates a single-axis proposal measured in sRGB units", () => {
    const proposal = createProposalFromField({
      field: accentField(["hue"]),
      settings,
      now: 1000,
      random: randomSequence([0.5, 0.5, 0.6, 0.2]),
    });

    expect(proposal).not.toBeNull();
    expect(proposal?.samplerId).toBe("singleAxis");
    expect(proposal?.steps).toHaveLength(1);
    expect(proposal?.steps[0]?.targetId).toBe("accent");
    expect(proposal?.steps[0]?.axis).toBe("hue");
    expect(proposal?.overlay["--interactive-accent"]).toMatch(/^#[0-9a-f]{6}$/);
    expect(proposal?.label).toContain("Accent");
  });

  it("realizes a displacement whose sRGB length matches the sampled magnitude", () => {
    const proposal = createProposalFromField({
      field: accentField(["lightness"]),
      settings,
      now: 1000,
      random: randomSequence([0.5, 0.5, 0.7, 0.9]),
    });

    expect(proposal).not.toBeNull();
    const magnitude = Math.abs(proposal!.steps[0]!.magnitude);
    expect(magnitude).toBeGreaterThan(0);
    expect(magnitude).toBeLessThanOrEqual(settings.sampler.rgbStep + 1e-9);

    const before = parseOklchColor(proposal!.before["--interactive-accent"]!)!;
    const after = parseOklchColor(proposal!.overlay["--interactive-accent"]!)!;
    // The solver targets the magnitude in sRGB space; allow a little slack for
    // the hex round-trip used to store the colour.
    expect(srgbDistance(before, after)).toBeCloseTo(magnitude, 2);
  });

  it("returns null when no group carries any weight", () => {
    const field: ColorField = {
      groups: accentField(["hue"]).groups.map((group) => ({ ...group, weight: 0 })),
    };

    expect(
      createProposalFromField({ field, settings, now: 1, random: randomSequence([0.5]) }),
    ).toBeNull();
  });

  it("accepts proposals and keeps undo snapshots", () => {
    const proposal = proposalFixture();

    const accepted = acceptProposal({
      committedOverlay: { "--interactive-accent": "#a6e3a1" },
      history: [],
      proposal,
      parentId: null,
      historyLimit: 10,
      acceptedAt: 3,
    });

    expect(accepted.overlay["--interactive-accent"]).toBe("#9ee6aa");
    expect(accepted.history).toHaveLength(1);
    expect(accepted.accepted.label).toBe(proposal.label);
    expect(accepted.accepted.steps).toEqual(proposal.steps);
    expect(accepted.accepted.parentId).toBeNull();

    const undone = undoLastAccepted({
      overlay: accepted.overlay,
      history: accepted.history,
    });

    expect(undone.overlay["--interactive-accent"]).toBe("#a6e3a1");
    expect(undone.history).toHaveLength(0);
  });

  it("accepts the visible proposal when effects are visible", () => {
    const accepted = acceptVisibleState({
      committedOverlay: { "--interactive-accent": "#a6e3a1" },
      history: [],
      proposal: proposalFixture(),
      effectsVisible: true,
      parentId: null,
      historyLimit: 10,
      acceptedAt: 3,
    });

    expect(accepted.overlay["--interactive-accent"]).toBe("#9ee6aa");
    expect(accepted.accepted.steps).toHaveLength(1);
  });

  it("keeps the current state when the proposal is toggled off", () => {
    const accepted = acceptVisibleState({
      committedOverlay: { "--interactive-accent": "#a6e3a1" },
      history: [],
      proposal: proposalFixture(),
      effectsVisible: false,
      parentId: null,
      historyLimit: 10,
      acceptedAt: 3,
    });

    expect(accepted.overlay["--interactive-accent"]).toBe("#a6e3a1");
    expect(accepted.accepted.steps).toEqual([]);
    expect(accepted.accepted.before).toEqual(accepted.accepted.after);
  });

  it("keeps user weights independent of binary visibility", () => {
    const root = document.createElement("div");
    root.classList.add("markdown-preview-view");
    const heading = document.createElement("h1");
    root.appendChild(heading);
    document.body.appendChild(root);
    root.getBoundingClientRect = () => rect(0, 0, 100, 100);
    heading.getBoundingClientRect = () => rect(10, 10, 12, 12);
    const visibleSettings = structuredClone(DEFAULT_SETTINGS);
    for (const target of Object.values(visibleSettings.targets)) target.mode = "off";
    visibleSettings.targets.heading1 = { mode: "visible", weight: 2.7 };

    const [small] = samplingTargetStatuses(root, visibleSettings, {
      "--h1-color": "#a6e3a1",
    });
    const headingStatus = samplingTargetStatuses(root, visibleSettings, {
      "--h1-color": "#a6e3a1",
    }).find((status) => status.target.id === "heading1")!;
    expect(small?.state).toBe("off");
    expect(headingStatus.state).toBe("active");
    expect(headingStatus.group?.weight).toBe(2.7);

    heading.getBoundingClientRect = () => rect(10, 10, 90, 90);
    const large = samplingTargetStatuses(root, visibleSettings, {
      "--h1-color": "#a6e3a1",
    }).find((status) => status.target.id === "heading1")!;
    expect(large.state).toBe("active");
    expect(large.group?.weight).toBe(2.7);
    root.remove();
  });
});

function rect(left: number, top: number, right: number, bottom: number): DOMRect {
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect;
}

function accentField(operators: OperatorKind[], value = "#a6e3a1"): ColorField {
  const color = parseOklchColor(value);
  if (!color) {
    throw new Error("fixture colour failed to parse");
  }

  return {
    groups: [
      {
        target: {
          id: "accent",
          label: "Accent",
          variables: ["--interactive-accent"],
          structural: true,
          fallbackProperty: "color",
          operators,
        },
        colors: [{ variable: "--interactive-accent", value, color }],
        weight: 1,
      },
    ],
  };
}

function proposalFixture(): Proposal {
  return {
    id: "proposal-1",
    createdAt: 1,
    expiresAt: 2,
    samplerId: "singleAxis",
    label: "Accent · hue +5.0%",
    steps: [
      { targetId: "accent", targetLabel: "Accent", axis: "hue", magnitude: 0.05 },
    ],
    variables: ["--interactive-accent"],
    before: { "--interactive-accent": "#a6e3a1" },
    overlay: { "--interactive-accent": "#9ee6aa" },
  };
}

function randomSequence(values: number[]) {
  let index = 0;
  return {
    next: () => values[Math.min(index++, values.length - 1)] ?? 0,
  };
}
