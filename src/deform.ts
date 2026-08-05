import {
  formatOklchColor,
  mutateOklch,
  oklchOperatorProbabilities,
  solveAxisStepForMagnitude,
  type OklchColor,
} from "./color";
import {
  standardNormal,
  uniformChoice,
  uniformInBall,
  weightedChoice,
  type RandomSource,
} from "./random";
import type {
  DeformationStep,
  OperatorKind,
  Overlay,
  SamplerId,
  SamplerSettings,
  TargetGroup,
  TargetId,
} from "./types";

/**
 * The deformation pipeline in one breath:
 *
 *   ColorField  --(active pdf)-->  GroupMagnitudes  --(realize)-->  Overlay
 *
 * A {@link ColorField} is the current R^3N state: N colour groups, each carrying
 * its resolved colours and an on-screen prominence `weight`. A
 * {@link DeformationSampler} (the *pdf*) maps that field to a sparse vector of
 * signed sRGB-L2 magnitudes over groups × {hue, chroma, lightness}. The shared
 * {@link realizeDeformation} turns those magnitudes into an actual overlay by
 * solving, per colour, for the OKLCH step that lands the requested sRGB
 * displacement. New experiments only ever touch a sampler + its UI knobs.
 */

export interface FieldColor {
  variable: string;
  value: string;
  color: OklchColor;
}

export interface FieldGroup {
  target: TargetGroup;
  colors: FieldColor[];
  /** On-screen prominence; 0 means effectively invisible (never perturbed). */
  weight: number;
}

export interface ColorField {
  groups: FieldGroup[];
}

export type AxisMagnitudes = Partial<Record<OperatorKind, number>>;
export type GroupMagnitudes = Map<TargetId, AxisMagnitudes>;

export interface DeformationSampler {
  id: SamplerId;
  label: string;
  description: string;
  sample(
    field: ColorField,
    settings: SamplerSettings,
    random: RandomSource,
  ): GroupMagnitudes | null;
}

export interface RealizedDeformation {
  steps: DeformationStep[];
  before: Overlay;
  overlay: Overlay;
  variables: string[];
}

// Axes are applied in this order against the running colour, so each axis's
// sRGB displacement is measured relative to the state just before it moves.
const AXIS_ORDER: OperatorKind[] = ["lightness", "chroma", "hue"];

export function groupMagnitudesFromSteps(
  steps: DeformationStep[],
): GroupMagnitudes {
  const magnitudes: GroupMagnitudes = new Map();
  for (const step of steps) {
    const axes = magnitudes.get(step.targetId) ?? {};
    axes[step.axis] = step.magnitude;
    magnitudes.set(step.targetId, axes);
  }
  return magnitudes;
}

/**
 * Turn sampled per-group magnitudes into a concrete overlay. Every colour in a
 * group is moved by the *same* sRGB magnitude on each axis, so the group shifts
 * coherently in perceptual terms even though the underlying OKLCH steps differ.
 */
export function realizeDeformation(
  field: ColorField,
  magnitudes: GroupMagnitudes,
): RealizedDeformation {
  const before: Overlay = {};
  const overlay: Overlay = {};
  const steps: DeformationStep[] = [];

  for (const group of field.groups) {
    const axisMagnitudes = magnitudes.get(group.target.id);
    if (!axisMagnitudes) {
      continue;
    }

    const activeAxes = AXIS_ORDER.filter(
      (axis) =>
        group.target.operators.includes(axis) &&
        Math.abs(axisMagnitudes[axis] ?? 0) > 0,
    );
    if (activeAxes.length === 0) {
      continue;
    }

    let groupChanged = false;
    for (const fieldColor of group.colors) {
      let current = fieldColor.color;
      for (const axis of activeAxes) {
        const step = solveAxisStepForMagnitude(current, axis, axisMagnitudes[axis] ?? 0);
        if (step !== 0) {
          current = mutateOklch(current, { operator: axis, amount: step });
        }
      }

      const formatted = formatOklchColor(current);
      if (!formatted || formatted === fieldColor.value) {
        continue;
      }
      before[fieldColor.variable] = fieldColor.value;
      overlay[fieldColor.variable] = formatted;
      groupChanged = true;
    }

    if (groupChanged) {
      for (const axis of activeAxes) {
        steps.push({
          targetId: group.target.id,
          targetLabel: group.target.label,
          axis,
          magnitude: axisMagnitudes[axis] ?? 0,
        });
      }
    }
  }

  return { steps, before, overlay, variables: Object.keys(overlay) };
}

// --- samplers (the swappable pdfs) ---------------------------------------- //

/** A signed magnitude biased away from zero so accepted nudges stay noticeable. */
function noticeableMagnitude(
  scale: number,
  random: RandomSource,
  floorFraction = 0.35,
): number {
  const span = 1 - floorFraction;
  const radius = (floorFraction + random.next() * span) * scale;
  return random.next() < 0.5 ? -radius : radius;
}

/** Exact field projection available to every sampler and diagnostic view. */
export function samplerEligibleGroups(field: ColorField): FieldGroup[] {
  return field.groups.filter(
    (group) => group.weight > 0 && group.colors.length > 0,
  );
}

function pickGroupByWeight(
  field: ColorField,
  random: RandomSource,
): FieldGroup | null {
  return weightedChoice(
    samplerEligibleGroups(field).map((group) => ({ value: group, weight: group.weight })),
    random,
  );
}

/**
 * The classic behaviour: one colour group (chosen uniformly among the visible
 * ones), one OKLCH axis (hue / saturation / brightness, weighted by the
 * chroma-aware operator probabilities), nudged by a magnitude measured in
 * sRGB-L2 so the on-screen jump is even. The calm, predictable default.
 */
const singleAxis: DeformationSampler = {
  id: "singleAxis",
  label: "Single colour · single axis",
  description:
    "Nudge one visible colour group along one axis (hue / saturation / brightness) by up to the sRGB step.",
  sample(field, settings, random) {
    const group = uniformChoice(samplerEligibleGroups(field), random);
    const representative = group?.colors[0]?.color;
    if (!group || !representative) {
      return null;
    }

    const probabilities = oklchOperatorProbabilities(representative);
    const axis = weightedChoice(
      group.target.operators.map((operator) => ({
        value: operator,
        weight: probabilities[operator],
      })),
      random,
    );
    if (!axis) {
      return null;
    }

    return new Map([
      [group.target.id, { [axis]: noticeableMagnitude(settings.rgbStep, random) }],
    ]);
  },
};

/**
 * Local move done right: sample a point uniformly (by volume) from the ball of
 * radius `rgbStep` in the orthonormal sRGB-magnitude coordinates of the group's
 * axes. Directions stay OKLCH-natural, the metric is RGB.
 */
const localRgbBall: DeformationSampler = {
  id: "localRgbBall",
  label: "Local sRGB ball",
  description:
    "Perturb one group by a point drawn uniformly from the sRGB-metric epsilon-ball around its current colour.",
  sample(field, settings, random) {
    const group = pickGroupByWeight(field, random);
    if (!group) {
      return null;
    }

    const axes = group.target.operators;
    const ball = uniformInBall(settings.rgbStep, axes.length, random);
    const axisMagnitudes: AxisMagnitudes = {};
    axes.forEach((axis, index) => {
      axisMagnitudes[axis] = ball[index] ?? 0;
    });

    return new Map([[group.target.id, axisMagnitudes]]);
  },
};

/**
 * The weight-conditioned joint Gaussian (default). Pick a primary group with
 * probability proportional to its prominence `w`, then perturb every group `i`
 * with variance `jointScale * rgbStep^2 * x/(x^2 + 1)` where `x = w / w_i`.
 *
 * Since `x + 1/x` is symmetric and minimised at `x = 1`, its reciprocal
 * `x/(x^2+1)` is maximised when weights match: groups of *similar* prominence
 * co-move, while a far-off-weight group (e.g. the background when a faint
 * heading is primary) barely budges. Choosing a faint primary therefore spreads
 * a little movement across the other faint colours — a perceptual neighbourhood.
 */
const weightedJointGaussian: DeformationSampler = {
  id: "weightedJointGaussian",
  label: "Weighted joint Gaussian",
  description:
    "Pick a primary group by prominence, then co-move groups of similar prominence. Background stays put unless it is itself primary.",
  sample(field, settings, random) {
    const groups = samplerEligibleGroups(field);
    if (groups.length === 0) {
      return null;
    }

    const primary = weightedChoice(
      groups.map((group) => ({ value: group, weight: group.weight })),
      random,
    );
    if (!primary) {
      return null;
    }

    const w = primary.weight;
    const varianceScale = settings.jointScale * settings.rgbStep * settings.rgbStep;
    const magnitudes: GroupMagnitudes = new Map();

    for (const group of groups) {
      const x = w / group.weight;
      const variance = varianceScale * (x / (x * x + 1));
      const sigma = Math.sqrt(Math.max(0, variance));
      if (sigma <= 0) {
        continue;
      }

      const axisMagnitudes: AxisMagnitudes = {};
      for (const axis of group.target.operators) {
        axisMagnitudes[axis] = standardNormal(random) * sigma;
      }
      if (Object.keys(axisMagnitudes).length > 0) {
        magnitudes.set(group.target.id, axisMagnitudes);
      }
    }

    return magnitudes.size > 0 ? magnitudes : null;
  },
};

export const SAMPLERS: Record<SamplerId, DeformationSampler> = {
  weightedJointGaussian,
  localRgbBall,
  singleAxis,
};

export function getSampler(id: SamplerId): DeformationSampler {
  return SAMPLERS[id] ?? SAMPLERS.weightedJointGaussian;
}

export const SAMPLER_OPTIONS: DeformationSampler[] = [
  singleAxis,
  localRgbBall,
  weightedJointGaussian,
];

// --- human-readable summaries --------------------------------------------- //

export function formatSignedMagnitude(magnitude: number): string {
  const sign = magnitude >= 0 ? "+" : "-";
  return `${sign}${(Math.abs(magnitude) * 100).toFixed(1)}%`;
}

/** A short, self-contained label for a sampled deformation. */
export function describeDeformation(steps: DeformationStep[]): string {
  if (steps.length === 0) {
    return "no change";
  }

  const byGroup = new Map<string, DeformationStep[]>();
  for (const step of steps) {
    const group = byGroup.get(step.targetLabel) ?? [];
    group.push(step);
    byGroup.set(step.targetLabel, group);
  }

  if (byGroup.size === 1) {
    const [label, group] = [...byGroup][0]!;
    const axes = group
      .map((step) => `${step.axis} ${formatSignedMagnitude(step.magnitude)}`)
      .join(", ");
    return `${label} · ${axes}`;
  }

  const labels = [...byGroup.keys()];
  const head = labels.slice(0, 2).join(", ");
  const rest = labels.length > 2 ? ` +${labels.length - 2}` : "";
  return `${head}${rest} · ${steps.length} moves`;
}
