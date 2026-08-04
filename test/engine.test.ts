import { describe, expect, it } from "vitest";

import {
  acceptProposal,
  acceptVisibleState,
  createProposal,
  undoLastAccepted,
} from "../src/engine";
import { DEFAULT_SETTINGS } from "../src/settings";
import type { Proposal, TargetGroup } from "../src/types";

const target: TargetGroup = {
  id: "accent",
  label: "Accent",
  variables: ["--interactive-accent"],
  structural: true,
  fallbackProperty: "color",
  operators: ["hue"],
};

const lightnessTarget: TargetGroup = {
  ...target,
  operators: ["lightness"],
};

describe("engine", () => {
  it("creates a proposal from committed overlay values", () => {
    const proposal = createProposal({
      root: document.body,
      target,
      settings: DEFAULT_SETTINGS,
      committedOverlay: {
        "--interactive-accent": "#a6e3a1",
      },
      now: 1000,
      random: {
        next: () => 0.75,
      },
    });

    expect(proposal).not.toBeNull();
    expect(proposal?.operator).toBe("hue");
    expect(proposal?.amount).toBe(9);
    expect(proposal?.overlay["--interactive-accent"]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("shifts non-periodic mutation intervals instead of relying on clamping", () => {
    const proposal = createProposal({
      root: document.body,
      target: lightnessTarget,
      settings: DEFAULT_SETTINGS,
      committedOverlay: {
        "--interactive-accent": "#ffffff",
      },
      now: 1000,
      random: randomSequence([0, 0.75]),
    });

    expect(proposal).not.toBeNull();
    expect(proposal?.operator).toBe("lightness");
    expect(proposal?.amount).toBeCloseTo(-0.01);
    expect(proposal?.overlay["--interactive-accent"]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("accepts proposals and keeps undo snapshots", () => {
    const proposal = proposalFixture();

    const accepted = acceptProposal({
      committedOverlay: {
        "--interactive-accent": "#a6e3a1",
      },
      history: [],
      proposal,
      parentId: null,
      historyLimit: 10,
      acceptedAt: 3,
    });

    expect(accepted.overlay["--interactive-accent"]).toBe("#9ee6aa");
    expect(accepted.history).toHaveLength(1);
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
      committedOverlay: {
        "--interactive-accent": "#a6e3a1",
      },
      history: [],
      proposal: proposalFixture(),
      effectsVisible: true,
      parentId: null,
      historyLimit: 10,
      acceptedAt: 3,
    });

    expect(accepted.overlay["--interactive-accent"]).toBe("#9ee6aa");
    expect(accepted.accepted.amount).toBe(9);
  });

  it("keeps the current state when the proposal is toggled off", () => {
    const accepted = acceptVisibleState({
      committedOverlay: {
        "--interactive-accent": "#a6e3a1",
      },
      history: [],
      proposal: proposalFixture(),
      effectsVisible: false,
      parentId: null,
      historyLimit: 10,
      acceptedAt: 3,
    });

    expect(accepted.overlay["--interactive-accent"]).toBe("#a6e3a1");
    expect(accepted.accepted.amount).toBe(0);
    expect(accepted.accepted.before).toEqual(accepted.accepted.after);
  });
});

function proposalFixture(): Proposal {
  return {
    id: "proposal-1",
    createdAt: 1,
    expiresAt: 2,
    targetId: "accent",
    targetLabel: "Accent",
    variables: ["--interactive-accent"],
    operator: "hue",
    amount: 9,
    before: {
      "--interactive-accent": "#a6e3a1",
    },
    overlay: {
      "--interactive-accent": "#9ee6aa",
    },
  };
}

function randomSequence(values: number[]) {
  let index = 0;
  return {
    next: () => values[Math.min(index++, values.length - 1)] ?? 0,
  };
}
