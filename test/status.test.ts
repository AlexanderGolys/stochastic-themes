import { describe, expect, it } from "vitest";

import { statusText } from "../src/status";
import type { AcceptedSnapshot, Proposal } from "../src/types";

describe("statusText", () => {
  it("shows ready without an active or accepted mutation", () => {
    expect(
      statusText({
        proposal: null,
        latestAccepted: null,
        effectsVisible: true,
      }),
    ).toBe("ST: ready");
  });

  it("shows the active proposal before the latest accepted mutation", () => {
    const latestAccepted = accepted({ targetLabel: "Links", amount: -0.025 });
    const proposal = proposed({ targetLabel: "Accent", amount: 12.345 });

    expect(statusText({ proposal, latestAccepted, effectsVisible: true })).toBe(
      "ST: Accent hue +12.3deg preview",
    );
  });

  it("shows the latest accepted mutation when no proposal is active", () => {
    const latestAccepted = accepted({ targetLabel: "Links", amount: -0.025 });

    expect(
      statusText({ proposal: null, latestAccepted, effectsVisible: true }),
    ).toBe(
      "ST: Links lightness -0.025 applied",
    );
  });

  it("shows when the current mutation is hidden for comparison", () => {
    const latestAccepted = accepted({ targetLabel: "Links", amount: -0.025 });

    expect(
      statusText({ proposal: null, latestAccepted, effectsVisible: false }),
    ).toBe("ST: previous state");
  });

  it("shows baseline preview when an active proposal is hidden", () => {
    const proposal = proposed({ targetLabel: "Accent", amount: 12.345 });

    expect(
      statusText({ proposal, latestAccepted: null, effectsVisible: false }),
    ).toBe("ST: baseline preview");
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
