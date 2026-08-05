import { parseOklchColor } from "./color";
import {
  describeDeformation,
  getSampler,
  realizeDeformation,
  type ColorField,
  type FieldGroup,
} from "./deform";
import { mathRandom, randomId, type RandomSource } from "./random";
import { resolveTargetVariables } from "./resolver";
import { TARGET_GROUPS, targetIsVisible } from "./targets";
import type {
  AcceptedSnapshot,
  Overlay,
  PluginSettings,
  Proposal,
  SamplingTargetState,
  TargetGroup,
} from "./types";

export interface SamplingTargetStatus {
  target: TargetGroup;
  state: SamplingTargetState;
  weight: number;
  group: FieldGroup | null;
}

/**
 * Resolve the current R^3N colour state: one {@link FieldGroup} per enabled
 * target, carrying its live colours and its user-controlled sampling weight. Pure DOM
 * reads — the sampling that follows is decoupled and side-effect free.
 */
export function buildColorField(
  root: ParentNode,
  settings: PluginSettings,
  committedOverlay: Overlay,
): ColorField {
  return {
    groups: samplingTargetStatuses(root, settings, committedOverlay)
      .flatMap((status) => status.state === "active" && status.group ? [status.group] : []),
  };
}

export function samplingTargetStatuses(
  root: ParentNode,
  settings: PluginSettings,
  committedOverlay: Overlay,
): SamplingTargetStatus[] {
  return TARGET_GROUPS.map((target) => {
    const targetSettings = settings.targets[target.id];
    if (targetSettings.mode === "off") {
      return { target, state: "off", weight: targetSettings.weight, group: null };
    }

    const isDetected = targetSettings.mode === "always" || targetIsVisible(root, target);
    if (!isDetected) {
      return { target, state: "inactive", weight: targetSettings.weight, group: null };
    }

    const group = resolveFieldGroup(root, target, committedOverlay, targetSettings.weight);
    return {
      target,
      state: group ? "active" : "inactive",
      weight: targetSettings.weight,
      group,
    };
  });
}

function resolveFieldGroup(
  root: ParentNode,
  target: TargetGroup,
  committedOverlay: Overlay,
  weight: number,
): FieldGroup | null {
  const resolved = resolveTargetVariables(root, target, committedOverlay);
  const colors = resolved.flatMap((item) => {
    if (!item.value) {
      return [];
    }
    const color = parseOklchColor(item.value);
    return color ? [{ variable: item.variable, value: item.value, color }] : [];
  });

  return colors.length > 0 ? { target, colors, weight } : null;
}

/** Sample and realize a deformation over an already-built field (DOM-free). */
export function createProposalFromField(params: {
  field: ColorField;
  settings: PluginSettings;
  now: number;
  random?: RandomSource;
}): Proposal | null {
  if (params.field.groups.length === 0) {
    return null;
  }

  const sampler = getSampler(params.settings.sampler.active);
  const magnitudes = sampler.sample(
    params.field,
    params.settings.sampler,
    params.random ?? mathRandom,
  );
  if (!magnitudes || magnitudes.size === 0) {
    return null;
  }

  const realized = realizeDeformation(params.field, magnitudes);
  if (realized.variables.length === 0) {
    return null;
  }

  return {
    id: randomId("proposal"),
    createdAt: params.now,
    expiresAt: params.now + params.settings.timeoutMs,
    samplerId: sampler.id,
    label: describeDeformation(realized.steps),
    steps: realized.steps,
    variables: realized.variables,
    before: realized.before,
    overlay: realized.overlay,
  };
}

export function createProposal(params: {
  root: ParentNode;
  settings: PluginSettings;
  committedOverlay: Overlay;
  now: number;
  random?: RandomSource;
}): Proposal | null {
  const field = buildColorField(params.root, params.settings, params.committedOverlay);
  return createProposalFromField({
    field,
    settings: params.settings,
    now: params.now,
    random: params.random,
  });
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
    samplerId: params.proposal.samplerId,
    label: params.proposal.label,
    steps: params.proposal.steps,
    before: { ...params.proposal.before, ...params.committedOverlay },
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
    samplerId: params.proposal.samplerId,
    label: "Kept current state",
    steps: [],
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
