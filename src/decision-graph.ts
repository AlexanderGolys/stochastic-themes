import type { AcceptedSnapshot, Overlay } from "./types";

export const ROOT_DECISION_ID = "root";

export interface DecisionGraphNode {
  id: string;
  parentId: string | null;
  label: string;
  detail: string;
  overlay: Overlay;
  depth: number;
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
    },
  ];

  for (const [index, snapshot] of history.entries()) {
    const parentId = snapshot.parentId ?? ROOT_DECISION_ID;
    nodes.push({
      id: snapshot.id,
      parentId,
      label: `${index + 1}. ${snapshot.targetLabel}`,
      detail: `${snapshot.operator} ${formatSignedAmount(
        snapshot.operator,
        snapshot.amount,
      )}`,
      overlay: snapshot.after,
      depth: (nodes.find((node) => node.id === parentId)?.depth ?? 0) + 1,
    });
  }

  return nodes;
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

function formatSignedAmount(operator: string, amount: number): string {
  const sign = amount >= 0 ? "+" : "";

  if (operator === "hue") {
    return `${sign}${amount.toFixed(1)}deg`;
  }

  return `${sign}${amount.toFixed(3)}`;
}
