import { describe, expect, it } from "vitest";

import { acceptProposal, createProposal, undoLastAccepted } from "../src/engine";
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

  it("accepts proposals and keeps undo snapshots", () => {
    const proposal: Proposal = {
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
});
