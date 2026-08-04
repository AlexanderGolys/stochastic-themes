import { OKLCH_CHANNEL_DOMAINS, mutateColor, oklchChannelValue } from "./color";
import {
  centeredUniform,
  centeredUniformInDomain,
  randomId,
  uniformChoice,
  type NumericDomain,
  type RandomSource,
} from "./random";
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

  const resolved = resolveTargetVariables(
    params.root,
    params.target,
    params.committedOverlay,
  );
  const amount = sampleMutationAmount(
    operator,
    operatorRadius(operator, params.settings),
    resolved.map((item) => item.value),
    random,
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

export function acceptVisibleState(params: {
  committedOverlay: Overlay;
  history: AcceptedSnapshot[];
  proposal: Proposal;
  effectsVisible: boolean;
  parentId: string | null;
  historyLimit: number;
  acceptedAt: number;
}): { overlay: Overlay; history: AcceptedSnapshot[]; accepted: AcceptedSnapshot } {
  if (params.effectsVisible) {
    return acceptProposal(params);
  }

  const snapshot: AcceptedSnapshot = {
    id: randomId("accepted"),
    parentId: params.parentId,
    acceptedAt: params.acceptedAt,
    targetId: params.proposal.targetId,
    targetLabel: params.proposal.targetLabel,
    operator: params.proposal.operator,
    amount: 0,
    before: { ...params.committedOverlay },
    after: { ...params.committedOverlay },
  };

  const history = [...params.history, snapshot].slice(-params.historyLimit);
  return { overlay: params.committedOverlay, history, accepted: snapshot };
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

function sampleMutationAmount(
  operator: OperatorKind,
  radius: number,
  values: Array<string | null>,
  random?: RandomSource,
): number {
  if (operator === "hue") {
    return centeredUniform(radius, random);
  }

  const feasible = feasibleDeltaDomain(operator, values);
  if (!feasible) {
    return centeredUniform(radius, random);
  }

  return centeredUniformInDomain(radius, feasible, random);
}

function feasibleDeltaDomain(
  operator: Exclude<OperatorKind, "hue">,
  values: Array<string | null>,
): NumericDomain | null {
  const channelDomain = OKLCH_CHANNEL_DOMAINS[operator];
  let min = -Infinity;
  let max = Infinity;

  for (const value of values) {
    if (!value) {
      continue;
    }

    const channelValue = oklchChannelValue(value, operator);
    if (channelValue === null) {
      continue;
    }

    min = Math.max(min, channelDomain.min - channelValue);
    max = Math.min(max, channelDomain.max - channelValue);
  }

  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return null;
  }

  return { min, max };
}
