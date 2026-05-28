import { describe, expect, it } from "vitest";

import {
  activeOverlayForDecision,
  decisionGraphNodes,
  decisionSubtreeIds,
} from "../src/decision-graph";
import type { AcceptedSnapshot, Overlay } from "../src/types";

describe("decision graph helpers", () => {
  it("builds parented graph nodes from branched history", () => {
    const history = [
      accepted("a", null, {}, { "--accent": "#111111" }),
      accepted("b", "a", { "--accent": "#111111" }, { "--accent": "#222222" }),
      accepted("c", "a", { "--accent": "#111111" }, { "--accent": "#333333" }),
    ];

    expect(decisionGraphNodes(history).map((node) => [node.id, node.parentId])).toEqual([
      ["root", null],
      ["a", "root"],
      ["b", "a"],
      ["c", "a"],
    ]);
  });

  it("resolves the selected branch overlay", () => {
    const history = [
      accepted("a", null, {}, { "--accent": "#111111" }),
      accepted("b", "a", { "--accent": "#111111" }, { "--accent": "#222222" }),
    ];

    expect(activeOverlayForDecision(history, "b", {})).toEqual({
      "--accent": "#222222",
    });
    expect(activeOverlayForDecision(history, "root", {})).toEqual({});
  });

  it("finds a selected decision subtree", () => {
    const history = [
      accepted("a", null, {}, { "--accent": "#111111" }),
      accepted("b", "a", { "--accent": "#111111" }, { "--accent": "#222222" }),
      accepted("c", "a", { "--accent": "#111111" }, { "--accent": "#333333" }),
    ];

    expect([...decisionSubtreeIds(history, "a")].sort()).toEqual(["a", "b", "c"]);
  });
});

function accepted(
  id: string,
  parentId: string | null,
  before: Overlay,
  after: Overlay,
): AcceptedSnapshot {
  return {
    id,
    parentId,
    acceptedAt: 0,
    targetId: "accent",
    targetLabel: "Accent",
    operator: "hue",
    amount: 10,
    before,
    after,
  };
}
