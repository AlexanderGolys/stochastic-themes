import type { AcceptedSnapshot, Overlay, TargetId } from "./types";
import { parseOklchColor, srgbDistance } from "./color";
import { describeDeformation } from "./deform";
import { TARGET_GROUPS } from "./targets";

export const ROOT_DECISION_ID = "root";

export interface DecisionSwatch {
  variable: string;
  before: string | null;
  after: string | null;
}

export interface DecisionGraphNode {
  id: string;
  parentId: string | null;
  label: string;
  detail: string;
  overlay: Overlay;
  depth: number;
  /** Colours this single step changed (before -> after), for an inline preview. */
  swatches: DecisionSwatch[];
  /** Semantic groups changed by this node, used for compact graph styling. */
  targetIds: TargetId[];
}

export interface DecisionTreeNode {
  node: DecisionGraphNode;
  children: DecisionTreeNode[];
}

export interface DecisionColorChange {
  variable: string;
  before: string | null;
  after: string | null;
  targetLabels: string[];
  selectors: string[];
}

export interface DecisionStateDetails {
  id: string;
  label: string;
  path: DecisionGraphNode[];
  /** Cumulative change from the original root state to the selected node. */
  changes: DecisionColorChange[];
  /** The change contributed by the selected node alone (its before -> after). */
  stepChanges: DecisionColorChange[];
}

export function decisionGraphNodes(history: AcceptedSnapshot[]): DecisionGraphNode[] {
  const nodes: DecisionGraphNode[] = [
    {
      id: ROOT_DECISION_ID,
      parentId: null,
      label: "Original",
      detail: "Before accepted mutations",
      overlay: history[0]?.before ?? {},
      depth: 0,
      swatches: [],
      targetIds: [],
    },
  ];

  for (const [index, snapshot] of history.entries()) {
    const parentId = snapshot.parentId ?? ROOT_DECISION_ID;
    nodes.push({
      id: snapshot.id,
      parentId,
      label: `${index + 1}. ${nodeHeading(snapshot)}`,
      detail: snapshot.label || describeDeformation(snapshot.steps),
      overlay: snapshot.after,
      depth: (nodes.find((node) => node.id === parentId)?.depth ?? 0) + 1,
      swatches: overlayDiff(snapshot.before, snapshot.after).map((change) => ({
        variable: change.variable,
        before: change.before,
        after: change.after,
      })),
      targetIds: snapshotTargetIds(snapshot),
    });
  }

  return nodes;
}

function snapshotTargetIds(snapshot: AcceptedSnapshot): TargetId[] {
  const fromSteps = snapshot.steps.map((step) => step.targetId);
  const changedVariables = new Set(
    overlayDiff(snapshot.before, snapshot.after).map((change) => change.variable),
  );
  const inferred = TARGET_GROUPS
    .filter((target) => target.variables.some((variable) => changedVariables.has(variable)))
    .map((target) => target.id);
  return [...new Set([...fromSteps, ...inferred])];
}

/** The decision forest as a nested tree rooted at the synthetic "Original" node. */
export function decisionTree(history: AcceptedSnapshot[]): DecisionTreeNode {
  const nodes = decisionGraphNodes(history);
  const childrenByParent = new Map<string, DecisionGraphNode[]>();

  for (const node of nodes) {
    if (node.id === ROOT_DECISION_ID) {
      continue;
    }
    const parentId = node.parentId ?? ROOT_DECISION_ID;
    const siblings = childrenByParent.get(parentId) ?? [];
    siblings.push(node);
    childrenByParent.set(parentId, siblings);
  }

  const build = (node: DecisionGraphNode): DecisionTreeNode => ({
    node,
    children: (childrenByParent.get(node.id) ?? []).map(build),
  });

  const root = nodes.find((node) => node.id === ROOT_DECISION_ID) ?? nodes[0]!;
  return build(root);
}

export function overlayForDecision(
  history: AcceptedSnapshot[],
  selectedId: string | null,
): Overlay | null {
  if (!selectedId) {
    return null;
  }

  return decisionGraphNodes(history).find((node) => node.id === selectedId)?.overlay ?? null;
}

export function labelForDecision(
  history: AcceptedSnapshot[],
  selectedId: string | null,
): string | null {
  if (!selectedId) {
    return null;
  }

  return decisionGraphNodes(history).find((node) => node.id === selectedId)?.label ?? null;
}

export function decisionStateDetails(
  history: AcceptedSnapshot[],
  selectedId: string | null,
  fallback: Overlay,
): DecisionStateDetails {
  const nodes = decisionGraphNodes(history);
  const id = selectedId ?? ROOT_DECISION_ID;
  const selectedNode = nodes.find((node) => node.id === id) ?? nodes[0];
  const rootOverlay = history[0]?.before ?? {};
  const selectedOverlay = activeOverlayForDecision(history, selectedNode.id, fallback);
  const selectedSnapshot = activeDecisionSnapshot(history, selectedNode.id);

  return {
    id: selectedNode.id,
    label: selectedNode.label,
    path: decisionPath(nodes, selectedNode.id),
    changes: overlayDiff(rootOverlay, selectedOverlay),
    stepChanges: selectedSnapshot
      ? overlayDiff(selectedSnapshot.before, selectedSnapshot.after)
      : [],
  };
}

export interface LaidOutNode {
  node: DecisionGraphNode;
  x: number;
  y: number;
}

export interface DecisionTreeLayout {
  nodes: LaidOutNode[];
  columns: number;
  rows: number;
}

/**
 * A tidy top-down layout for drawing the history as an actual node-and-edge
 * tree: depth maps to the row (y), and each node's column (x) is the mean of
 * its children's columns, with leaves packed left to right. Sibling subtrees
 * are arranged from the centre out by height so the longest paths occupy the
 * visual middle instead of pulling the tree to one side. Coordinates are in
 * abstract grid units; the view scales them to pixels.
 */
export function decisionTreeLayout(history: AcceptedSnapshot[]): DecisionTreeLayout {
  const tree = decisionTree(history);
  const positions = new Map<string, { x: number; y: number }>();
  const subtreeHeights = new Map<string, number>();
  let nextLeaf = 0;

  const measureHeight = (subtree: DecisionTreeNode): number => {
    const height = subtree.children.length === 0
      ? 0
      : 1 + Math.max(...subtree.children.map(measureHeight));
    subtreeHeights.set(subtree.node.id, height);
    return height;
  };
  measureHeight(tree);

  const assign = (subtree: DecisionTreeNode, depth: number): number => {
    let x: number;
    if (subtree.children.length === 0) {
      x = nextLeaf;
      nextLeaf += 1;
    } else {
      const children = centreLongestSubtrees(subtree.children, subtreeHeights);
      const childXs = children.map((child) => assign(child, depth + 1));
      x = (childXs[0]! + childXs[childXs.length - 1]!) / 2;
    }
    positions.set(subtree.node.id, { x, y: depth });
    return x;
  };
  assign(tree, 0);

  const nodes = decisionGraphNodes(history).map((node) => {
    const position = positions.get(node.id) ?? { x: 0, y: node.depth };
    return { node, x: position.x, y: position.y };
  });

  return {
    nodes,
    columns: Math.max(1, nextLeaf),
    rows: nodes.reduce((max, node) => Math.max(max, node.y), 0) + 1,
  };
}

function centreLongestSubtrees(
  children: DecisionTreeNode[],
  heights: Map<string, number>,
): DecisionTreeNode[] {
  if (children.length < 2) {
    return children;
  }

  const ranked = children
    .map((child, sourceIndex) => ({
      child,
      sourceIndex,
      height: heights.get(child.node.id) ?? 0,
    }))
    .sort((left, right) =>
      right.height - left.height || left.sourceIndex - right.sourceIndex,
    );

  if (ranked[0]!.height === ranked[ranked.length - 1]!.height) {
    return children;
  }

  const ordered = new Array<DecisionTreeNode>(children.length);
  const middleLeft = Math.floor((children.length - 1) / 2);
  const slots: number[] = [middleLeft];
  for (let distance = 1; slots.length < children.length; distance += 1) {
    const right = middleLeft + distance;
    if (right < children.length) {
      slots.push(right);
    }
    const left = middleLeft - distance;
    if (left >= 0) {
      slots.push(left);
    }
  }

  ranked.forEach(({ child }, index) => {
    ordered[slots[index]!] = child;
  });
  return ordered;
}

export interface GroupChangeChain {
  targetId: TargetId;
  targetLabel: string;
  variable: string;
  /** Colours at each distinct stage along the path, base -> ... -> current. */
  stages: string[];
  /** sRGB-L2 magnitude (as a percentage) of each consecutive change. */
  magnitudesPct: number[];
  /** Net change from first to last stage, as a percentage. */
  totalPct: number;
  meanPct: number;
  /** Signed OKLCH lightness delta (percent) — positive is lighter. */
  lightnessDeltaPct: number;
}

export interface DecisionPathInfo {
  stepCount: number;
  meanStepMagnitudePct: number;
  totalChangePct: number;
  /** One representative chain per changed group, sorted by total change desc. */
  chains: GroupChangeChain[];
}

/**
 * Per-group colour evolution and summary statistics for the path from the
 * original root to the selected node.
 */
export function decisionPathInfo(
  history: AcceptedSnapshot[],
  selectedId: string | null,
): DecisionPathInfo {
  const nodes = decisionGraphNodes(history);
  const selectedNode =
    nodes.find((node) => node.id === (selectedId ?? ROOT_DECISION_ID)) ?? nodes[0]!;
  const snapshots = decisionPath(nodes, selectedNode.id)
    .slice(1)
    .map((node) => history.find((snapshot) => snapshot.id === node.id))
    .filter((snapshot): snapshot is AcceptedSnapshot => Boolean(snapshot));

  const chains: GroupChangeChain[] = [];
  for (const target of TARGET_GROUPS) {
    for (const variable of target.variables) {
      const stages = stageColors(snapshots, variable);
      if (stages.length < 2) {
        continue;
      }
      const magnitudesPct = stages
        .slice(1)
        .map((color, index) => srgbPercent(stages[index]!, color));
      chains.push({
        targetId: target.id,
        targetLabel: target.label,
        variable,
        stages,
        magnitudesPct,
        totalPct: srgbPercent(stages[0]!, stages[stages.length - 1]!),
        meanPct: mean(magnitudesPct),
        lightnessDeltaPct: lightnessDeltaPercent(stages[0]!, stages[stages.length - 1]!),
      });
      break; // one representative variable per group keeps the panel compact
    }
  }

  chains.sort((left, right) => right.totalPct - left.totalPct);
  const allMagnitudes = chains.flatMap((chain) => chain.magnitudesPct);

  return {
    stepCount: snapshots.length,
    meanStepMagnitudePct: mean(allMagnitudes),
    totalChangePct: chains.reduce((sum, chain) => sum + chain.totalPct, 0),
    chains,
  };
}

function stageColors(snapshots: AcceptedSnapshot[], variable: string): string[] {
  const stages: string[] = [];
  for (const snapshot of snapshots) {
    if (!(variable in snapshot.after)) {
      continue;
    }
    if (stages.length === 0) {
      const base = snapshot.before[variable];
      if (base) {
        stages.push(base);
      }
    }
    const after = snapshot.after[variable];
    if (after && after !== stages[stages.length - 1]) {
      stages.push(after);
    }
  }
  return stages;
}

function srgbPercent(a: string, b: string): number {
  const colorA = parseOklchColor(a);
  const colorB = parseOklchColor(b);
  return colorA && colorB ? srgbDistance(colorA, colorB) * 100 : 0;
}

function lightnessDeltaPercent(a: string, b: string): number {
  const colorA = parseOklchColor(a);
  const colorB = parseOklchColor(b);
  return colorA && colorB ? (colorB.l - colorA.l) * 100 : 0;
}

function mean(values: number[]): number {
  return values.length === 0
    ? 0
    : values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function activeDecisionSnapshot(
  history: AcceptedSnapshot[],
  selectedId: string | null,
): AcceptedSnapshot | null {
  if (!selectedId) {
    return null;
  }

  return history.find((snapshot) => snapshot.id === selectedId) ?? null;
}

export function activeOverlayForDecision(
  history: AcceptedSnapshot[],
  selectedId: string | null,
  fallback: Overlay,
): Overlay {
  if (!selectedId || selectedId === ROOT_DECISION_ID) {
    return history[0]?.before ?? fallback;
  }

  return activeDecisionSnapshot(history, selectedId)?.after ?? fallback;
}

export function latestDecisionId(history: AcceptedSnapshot[]): string | null {
  return history.at(-1)?.id ?? null;
}

export function decisionSubtreeIds(
  history: AcceptedSnapshot[],
  rootId: string,
): Set<string> {
  const ids = new Set<string>([rootId]);
  let changed = true;

  while (changed) {
    changed = false;
    for (const snapshot of history) {
      if (snapshot.parentId && ids.has(snapshot.parentId) && !ids.has(snapshot.id)) {
        ids.add(snapshot.id);
        changed = true;
      }
    }
  }

  return ids;
}

/** Remove a node and its whole subtree. The synthetic root cannot be deleted. */
export function deleteDecisionSubtree(
  history: AcceptedSnapshot[],
  id: string,
): AcceptedSnapshot[] {
  if (id === ROOT_DECISION_ID) {
    return history;
  }
  const removed = decisionSubtreeIds(history, id);
  return history.filter((snapshot) => !removed.has(snapshot.id));
}

/**
 * Clone a node as a sibling under the same parent, producing a new branch. The
 * synthetic root has no snapshot and so cannot be duplicated.
 */
export function duplicateDecision(
  history: AcceptedSnapshot[],
  id: string,
  makeId: () => string,
): { history: AcceptedSnapshot[]; newId: string | null } {
  const index = history.findIndex((snapshot) => snapshot.id === id);
  if (index < 0) {
    return { history, newId: null };
  }

  const original = history[index]!;
  const copy: AcceptedSnapshot = {
    ...original,
    id: makeId(),
    before: { ...original.before },
    after: { ...original.after },
    steps: original.steps.map((step) => ({ ...step })),
  };

  return {
    history: [...history.slice(0, index + 1), copy, ...history.slice(index + 1)],
    newId: copy.id,
  };
}

/**
 * Restrict the history to the subtree rooted at `id`, promoting that node to a
 * top-level child of the synthetic root. Everything outside the subtree (the
 * node's ancestors and sibling branches) is discarded.
 */
export function reRootDecision(
  history: AcceptedSnapshot[],
  id: string,
): AcceptedSnapshot[] {
  if (id === ROOT_DECISION_ID) {
    return history;
  }

  const keep = decisionSubtreeIds(history, id);
  const kept = history
    .filter((snapshot) => keep.has(snapshot.id))
    .map((snapshot) =>
      snapshot.id === id ? { ...snapshot, parentId: null } : snapshot,
    );

  const target = kept.find((snapshot) => snapshot.id === id);
  if (!target) {
    return history;
  }

  return [target, ...kept.filter((snapshot) => snapshot.id !== id)];
}

export function overlayDiff(before: Overlay, after: Overlay): DecisionColorChange[] {
  const variables = [...new Set([
    ...Object.keys(before),
    ...Object.keys(after),
  ])].sort((left, right) => left.localeCompare(right));

  return variables.flatMap((variable) => {
    const previous = before[variable] ?? null;
    const next = after[variable] ?? null;
    if (previous === next) {
      return [];
    }

    const targets = TARGET_GROUPS.filter((target) => target.variables.includes(variable));
    return [{
      variable,
      before: previous,
      after: next,
      targetLabels: targets.map((target) => target.label),
      selectors: unique(targets.flatMap((target) => target.selectors ?? [])),
    }];
  });
}

function nodeHeading(snapshot: AcceptedSnapshot): string {
  if (snapshot.steps.length === 0) {
    // Migrated/legacy or no-op snapshots have no structured steps; fall back to
    // the stored human label instead of a generic placeholder.
    return snapshot.label || "Kept state";
  }
  const labels = [...new Set(snapshot.steps.map((step) => step.targetLabel))];
  if (labels.length === 1) {
    return labels[0]!;
  }
  return `${labels[0]} +${labels.length - 1}`;
}

function decisionPath(nodes: DecisionGraphNode[], selectedId: string): DecisionGraphNode[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const path: DecisionGraphNode[] = [];
  let current = byId.get(selectedId) ?? null;

  while (current) {
    path.push(current);
    current = current.parentId ? byId.get(current.parentId) ?? null : null;
  }

  return path.reverse();
}

function unique(values: string[]): string[] {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}
