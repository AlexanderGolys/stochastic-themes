import { mutateColor } from "./color";
import { centeredUniform, randomId, uniformChoice, type RandomSource } from "./random";
import { resolveTargetVariables } from "./resolver";
import type {
  AcceptedSnapshot,
  OperatorKind,
  Overlay,
  PluginSettings,
  Proposal,
  TargetGroup,
} from "./types";

export function createProposal(params: {
  root: ParentNode;
  target: TargetGroup;
  settings: PluginSettings;
  committedOverlay: Overlay;
  now: number;
  random?: RandomSource;
}): Proposal | null {
  const random = params.random;
  const operator = uniformChoice(params.target.operators, random);
  if (!operator) {
    return null;
  }

  const amount = centeredUniform(operatorRadius(operator, params.settings), random);
  const resolved = resolveTargetVariables(
    params.root,
    params.target,
    params.committedOverlay,
  );
  const before: Overlay = {};
  const overlay: Overlay = {};

  for (const item of resolved) {
    if (!item.value) {
      continue;
    }

    const mutated = mutateColor(item.value, { operator, amount });
    if (!mutated) {
      continue;
    }

    before[item.variable] = item.value;
    overlay[item.variable] = mutated;
  }

  if (Object.keys(overlay).length === 0) {
    return null;
  }

  return {
    id: randomId("proposal"),
    createdAt: params.now,
    expiresAt: params.now + params.settings.timeoutMs,
    targetId: params.target.id,
    targetLabel: params.target.label,
    variables: Object.keys(overlay),
    operator,
    amount,
    before,
    overlay,
  };
}

export function acceptProposal(params: {
  committedOverlay: Overlay;
  history: AcceptedSnapshot[];
  proposal: Proposal;
  parentId: string | null;
  historyLimit: number;
  acceptedAt: number;
}): { overlay: Overlay; history: AcceptedSnapshot[]; accepted: AcceptedSnapshot } {
  const overlay = {
    ...params.committedOverlay,
    ...params.proposal.overlay,
  };
  const snapshot: AcceptedSnapshot = {
    id: randomId("accepted"),
    parentId: params.parentId,
    acceptedAt: params.acceptedAt,
    targetId: params.proposal.targetId,
    targetLabel: params.proposal.targetLabel,
    operator: params.proposal.operator,
    amount: params.proposal.amount,
    before: { ...params.committedOverlay },
    after: overlay,
  };

  const history = [...params.history, snapshot].slice(-params.historyLimit);
  return { overlay, history, accepted: snapshot };
}

export function undoLastAccepted(params: {
  overlay: Overlay;
  history: AcceptedSnapshot[];
}): { overlay: Overlay; history: AcceptedSnapshot[]; undone: AcceptedSnapshot | null } {
  const undone = params.history.at(-1) ?? null;
  if (!undone) {
    return {
      overlay: params.overlay,
      history: params.history,
      undone,
    };
  }

  return {
    overlay: { ...undone.before },
    history: params.history.slice(0, -1),
    undone,
  };
}

function operatorRadius(
  operator: OperatorKind,
  settings: PluginSettings,
): number {
  if (operator === "hue") {
    return settings.operatorRadii.hueDegrees;
  }

  if (operator === "chroma") {
    return settings.operatorRadii.chroma;
  }

  return settings.operatorRadii.lightness;
}
