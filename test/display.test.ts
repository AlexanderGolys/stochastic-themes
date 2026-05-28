import { describe, expect, it } from "vitest";

import { visibleMutationState } from "../src/display";
import type { AcceptedSnapshot, Overlay, Proposal } from "../src/types";

describe("visibleMutationState", () => {
  it("shows the committed overlay and proposal when effects are visible", () => {
    const overlay = { "--color-base": "#111111" };
    const proposal = proposed({ "--color-accent": "#ff0000" });

    expect(
      visibleMutationState({
        overlay,
        proposal,
        activeAccepted: null,
        effectsVisible: true,
      }),
    ).toEqual({ overlay, proposal });
  });

  it("hides only the active proposal while preserving committed overlay", () => {
    const overlay = { "--color-base": "#111111" };
    const proposal = proposed({ "--color-accent": "#ff0000" });

    expect(
      visibleMutationState({
        overlay,
        proposal,
        activeAccepted: null,
        effectsVisible: false,
      }),
    ).toEqual({ overlay, proposal: null });
  });

  it("hides only the latest accepted adjustment", () => {
    const previous = { "--color-base": "#111111" };
    const overlay = {
      "--color-base": "#111111",
      "--color-accent": "#ff0000",
    };
    const latestAccepted = accepted(previous, overlay);

    expect(
      visibleMutationState({
        overlay,
        proposal: null,
        activeAccepted: latestAccepted,
        effectsVisible: false,
      }),
    ).toEqual({ overlay: previous, proposal: null });
  });

  it("hides all accepted overlay when there is no active accepted state", () => {
    const overlay = { "--color-accent": "#ff0000" };

    expect(
      visibleMutationState({
        overlay,
        proposal: null,
        activeAccepted: null,
        effectsVisible: false,
      }),
    ).toEqual({ overlay: {}, proposal: null });
  });
});

function proposed(overlay: Overlay): Proposal {
  return {
    id: "proposal-test",
    createdAt: 0,
    expiresAt: 1000,
    targetId: "accent",
    targetLabel: "Accent",
    variables: Object.keys(overlay),
    operator: "hue",
    amount: 10,
    before: {},
    overlay,
  };
}

function accepted(before: Overlay, after: Overlay): AcceptedSnapshot {
  return {
    id: "accepted-test",
    parentId: null,
    acceptedAt: 0,
    targetId: "accent",
    targetLabel: "Accent",
    operator: "hue",
    amount: 10,
    before,
    after,
  };
}
