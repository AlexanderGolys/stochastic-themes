import { describe, expect, it } from "vitest";

import { statusText } from "../src/status";
import type { AcceptedSnapshot, Proposal } from "../src/types";

describe("statusText", () => {
  it("shows when the plugin is still seeking a proposal", () => {
    expect(
      statusText({
        proposal: null,
        latestAccepted: null,
        effectsVisible: true,
      }),
    ).toBe("ST: seeking proposal");
  });

  it("shows the active proposal before the latest accepted mutation", () => {
    const latestAccepted = accepted({ targetLabel: "Links", amount: -0.025 });
    const proposal = proposed({ targetLabel: "Accent", amount: 12.345 });

    expect(statusText({ proposal, latestAccepted, effectsVisible: true })).toBe(
      "ST: candidate (modified): Accent hue +3.4%",
    );
  });

  it("shows the latest accepted mutation when no proposal is active", () => {
    const latestAccepted = accepted({ targetLabel: "Links", amount: -0.025 });

    expect(
      statusText({ proposal: null, latestAccepted, effectsVisible: true }),
    ).toBe(
      "ST: accepted (modified): Links lightness -2.5%",
    );
  });

  it("shows when the current mutation is hidden for comparison", () => {
    const latestAccepted = accepted({ targetLabel: "Links", amount: -0.025 });

    expect(
      statusText({ proposal: null, latestAccepted, effectsVisible: false }),
    ).toBe("ST: baseline (old), accepted hidden: Links lightness -2.5%");
  });

  it("shows baseline preview when an active proposal is hidden", () => {
    const proposal = proposed({ targetLabel: "Accent", amount: 12.345 });

    expect(
      statusText({ proposal, latestAccepted: null, effectsVisible: false }),
    ).toBe("ST: baseline (old), candidate hidden: Accent hue +3.4%");
  });
});

function proposed(params: {
  targetLabel: string;
  amount: number;
}): Proposal {
  return {
    id: "proposal-test",
    createdAt: 0,
    expiresAt: 1000,
    targetId: "accent",
    targetLabel: params.targetLabel,
    variables: ["--interactive-accent"],
    operator: "hue",
    amount: params.amount,
    before: {},
    overlay: {},
  };
}

function accepted(params: {
  targetLabel: string;
  amount: number;
}): AcceptedSnapshot {
  return {
    id: "accepted-test",
    parentId: null,
    acceptedAt: 0,
    targetId: "links",
    targetLabel: params.targetLabel,
    operator: "lightness",
    amount: params.amount,
    before: {},
    after: {},
  };
}
