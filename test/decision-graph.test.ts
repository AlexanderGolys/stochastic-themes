import { describe, expect, it } from "vitest";

import {
  activeOverlayForDecision,
  decisionGraphNodes,
  decisionPathInfo,
  decisionStateDetails,
  decisionSubtreeIds,
  decisionTree,
  decisionTreeLayout,
  deleteDecisionSubtree,
  duplicateDecision,
  reRootDecision,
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
    expect(decisionGraphNodes(history)[1]?.targetIds).toEqual(["accent"]);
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

  it("describes root-to-selected color changes and affected targets", () => {
    const history = [
      accepted("a", null, {}, {
        "--interactive-accent": "#111111",
      }),
      accepted("b", "a", {
        "--interactive-accent": "#111111",
      }, {
        "--interactive-accent": "#222222",
      }),
    ];

    const details = decisionStateDetails(history, "b", {});

    expect(details.path.map((node) => node.id)).toEqual(["root", "a", "b"]);
    expect(details.changes).toEqual([
      {
        variable: "--interactive-accent",
        before: null,
        after: "#222222",
        targetLabels: ["Accent"],
        selectors: [],
      },
    ]);
    // The step change is this node's own before -> after.
    expect(details.stepChanges).toEqual([
      {
        variable: "--interactive-accent",
        before: "#111111",
        after: "#222222",
        targetLabels: ["Accent"],
        selectors: [],
      },
    ]);
  });
});

describe("decision tree operations", () => {
  const branched = () => [
    accepted("a", null, {}, { "--accent": "#111111" }),
    accepted("b", "a", { "--accent": "#111111" }, { "--accent": "#222222" }),
    accepted("c", "a", { "--accent": "#111111" }, { "--accent": "#333333" }),
    accepted("d", "b", { "--accent": "#222222" }, { "--accent": "#444444" }),
  ];

  it("nests the history into a rooted tree", () => {
    const tree = decisionTree(branched());

    expect(tree.node.id).toBe("root");
    expect(tree.children.map((child) => child.node.id)).toEqual(["a"]);
    const a = tree.children[0]!;
    expect(a.children.map((child) => child.node.id)).toEqual(["b", "c"]);
    expect(a.children[0]!.children.map((child) => child.node.id)).toEqual(["d"]);
  });

  it("deletes a node together with its subtree", () => {
    const next = deleteDecisionSubtree(branched(), "b");
    expect(next.map((snapshot) => snapshot.id)).toEqual(["a", "c"]);
  });

  it("never deletes the synthetic root", () => {
    expect(deleteDecisionSubtree(branched(), "root")).toHaveLength(4);
  });

  it("duplicates a node as a sibling under the same parent", () => {
    const { history, newId } = duplicateDecision(branched(), "b", () => "b-copy");
    expect(newId).toBe("b-copy");
    const copy = history.find((snapshot) => snapshot.id === "b-copy");
    expect(copy?.parentId).toBe("a");
    expect(copy?.after).toEqual({ "--accent": "#222222" });
  });

  it("cannot duplicate the synthetic root", () => {
    const { newId } = duplicateDecision(branched(), "root", () => "x");
    expect(newId).toBeNull();
  });

  it("re-roots to the selected subtree and promotes it", () => {
    const next = reRootDecision(branched(), "b");
    expect(next.map((snapshot) => snapshot.id)).toEqual(["b", "d"]);
    expect(next[0]!.parentId).toBeNull();

    const tree = decisionTree(next);
    expect(tree.children.map((child) => child.node.id)).toEqual(["b"]);
  });

  it("lays the tree out with leaves packed and parents centered", () => {
    const layout = decisionTreeLayout(branched());
    expect(layout.columns).toBe(2);
    expect(layout.rows).toBe(4);

    const xs = new Map(layout.nodes.map((laid) => [laid.node.id, laid.x]));
    expect(xs.get("d")).toBe(0);
    expect(xs.get("c")).toBe(1);
    expect(xs.get("a")).toBe(0.5);
  });

  it("places the longest sibling subtrees closest to the middle", () => {
    const history = [
      accepted("a", null, {}, {}),
      accepted("b", null, {}, {}),
      accepted("c", null, {}, {}),
      accepted("d", null, {}, {}),
      accepted("e", null, {}, {}),
      accepted("f", null, {}, {}),
      accepted("a1", "a", {}, {}),
      accepted("a2", "a1", {}, {}),
      accepted("a3", "a2", {}, {}),
      accepted("c1", "c", {}, {}),
      accepted("e1", "e", {}, {}),
      accepted("f1", "f", {}, {}),
      accepted("f2", "f1", {}, {}),
    ];

    const layout = decisionTreeLayout(history);
    const xs = new Map(layout.nodes.map((laid) => [laid.node.id, laid.x]));

    expect(xs.get("a")).toBe(2);
    expect(xs.get("f")).toBe(3);
    expect(Math.abs(xs.get("a")! - 2.5)).toBeLessThan(
      Math.abs(xs.get("c")! - 2.5),
    );
    expect(Math.abs(xs.get("f")! - 2.5)).toBeLessThan(
      Math.abs(xs.get("e")! - 2.5),
    );
    expect([xs.get("b"), xs.get("d")].sort()).toEqual([0, 5]);
  });
});

describe("decisionPathInfo", () => {
  it("summarises per-group colour evolution from root to the selected node", () => {
    const history = [
      accepted("n1", null, { "--interactive-accent": "#000000" }, {
        "--interactive-accent": "#202020",
      }),
      accepted("n2", "n1", { "--interactive-accent": "#202020" }, {
        "--interactive-accent": "#404040",
      }),
    ];

    const info = decisionPathInfo(history, "n2");

    expect(info.stepCount).toBe(2);
    expect(info.chains).toHaveLength(1);
    const chain = info.chains[0]!;
    expect(chain.targetLabel).toBe("Accent");
    expect(chain.variable).toBe("--interactive-accent");
    expect(chain.stages).toEqual(["#000000", "#202020", "#404040"]);
    expect(chain.magnitudesPct).toHaveLength(2);
    expect(chain.totalPct).toBeGreaterThan(0);
    expect(chain.lightnessDeltaPct).toBeGreaterThan(0); // got lighter
    expect(info.meanStepMagnitudePct).toBeGreaterThan(0);
  });

  it("reports no chains at the original root", () => {
    const history = [
      accepted("n1", null, { "--interactive-accent": "#000000" }, {
        "--interactive-accent": "#202020",
      }),
    ];

    const info = decisionPathInfo(history, "root");
    expect(info.stepCount).toBe(0);
    expect(info.chains).toHaveLength(0);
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
    samplerId: "singleAxis",
    label: "Accent · hue +5.0%",
    steps: [
      { targetId: "accent", targetLabel: "Accent", axis: "hue", magnitude: 0.05 },
    ],
    before,
    after,
  };
}
