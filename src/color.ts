import { converter, formatHex, formatHex8, parse } from "culori";

import type { ColorOperator } from "./types";
import {
    boundedCenteredInterval,
    centeredUniform,
    centeredUniformInDomain,
    weightedChoice,
    type Distribution,
    type NumericDomain,
    type RandomSource,
} from "./random";
import type { OperatorKind } from "./types";

type BoundedOperatorKind = Exclude<OperatorKind, "hue">;
type OperatorRadii = Record<OperatorKind, number>;

export interface OklchColor {
    mode: "oklch";
    l: number;
    c: number;
    h: number;
    alpha?: number;
}

export type OperatorProbabilities = Record<OperatorKind, number>;

export interface ColorOperatorDistributionOptions {
    operators?: OperatorKind[];
    support?: OklchColor[];
    radii?: Partial<OperatorRadii>;
}

export interface ColorOperatorCandidate {
    operator: OperatorKind;
    domain: NumericDomain;
    weight: number;
}

const toOklch = converter("oklch");
const toRgb = converter("rgb");
const RGB_TRIPLET_COMMA_RE = /^\d+(\.\d+)?\s*,\s*\d+(\.\d+)?\s*,\s*\d+(\.\d+)?$/;
const RGB_TRIPLET_SPACE_RE = /^\d+(\.\d+)?\s+\d+(\.\d+)?\s+\d+(\.\d+)?$/;

const OKLCH_CHANNEL_DOMAINS: Record<BoundedOperatorKind, NumericDomain> = {
    chroma: { min: 0, max: 0.4 },
    lightness: { min: 0, max: 1 },
};

export const OKLCH_SPACE = {
    channelDomains: OKLCH_CHANNEL_DOMAINS,
    clamp: clampOklch,
    add: mutateOklch,
    channelValue: oklchChannelValue,
    operatorProbabilities: oklchOperatorProbabilities,
    operatorDistribution: colorOperatorDistribution,
};

export function parseOklchColor(value: string): OklchColor | null {
    const color = parseColor(value);
    if (!color)
        return null;

    const oklch = toOklch(color);
    if (!oklch || typeof oklch.l !== "number" || typeof oklch.c !== "number")
        return null;

    return {
        mode: "oklch",
        l: oklch.l,
        c: oklch.c,
        h: typeof oklch.h === "number" ? oklch.h : 0,
        alpha: typeof oklch.alpha === "number" ? clamp(oklch.alpha, 0, 1) : 1,
    };
}

export function mutateOklch(color: OklchColor, operation: ColorOperator): OklchColor {
    const next = clampOklch(color);

    if (operation.operator === "hue") {
        next.h = normalizeHue(next.h + operation.amount);
    } else if (operation.operator === "chroma") {
        next.c = clamp(next.c + operation.amount, 0, 0.4);
    } else {
        next.l = clamp(next.l + operation.amount, 0, 1);
    }

    return next;
}

export function formatOklchColor(color: OklchColor): string | null {
    const rgb = toRgb(color);
    if (!rgb)
        return null;

    const alpha = clamp(color.alpha ?? 1, 0, 1);
    return alpha < 1 ? formatHex8({ ...rgb, alpha }) : formatHex(rgb);
}

/**
 * The colour as a gamut-clamped sRGB vector in [0, 1]^3 — i.e. what the screen
 * actually shows. Distances in this space are the perceptual units the user
 * cares about, in contrast to the volatile OKLCH parametrisation.
 */
export function srgbVector(color: OklchColor): [number, number, number] {
    const rgb = toRgb(color);
    if (!rgb) {
        return [0, 0, 0];
    }
    return [
        clamp(rgb.r ?? 0, 0, 1),
        clamp(rgb.g ?? 0, 0, 1),
        clamp(rgb.b ?? 0, 0, 1),
    ];
}

export function srgbDistance(a: OklchColor, b: OklchColor): number {
    const [ar, ag, ab] = srgbVector(a);
    const [br, bg, bb] = srgbVector(b);
    return Math.hypot(ar - br, ag - bg, ab - bb);
}

// The widest OKLCH step we ever bracket per axis when solving for an sRGB
// displacement. Beyond these the mapping saturates against the gamut (lightness,
// chroma) or wraps (hue), so there is nothing to gain from a larger bracket.
const AXIS_MAX_STEP: Record<OperatorKind, number> = {
    hue: 180,
    chroma: 0.4,
    lightness: 1,
};

const SRGB_EPSILON = 1e-4;

/**
 * Solve for the signed OKLCH step along `axis` whose pushforward into sRGB has
 * L2 length `|magnitude|`, moving in the direction of `magnitude`'s sign. This
 * is the orthogonalising reparametrisation the user wanted: directions stay the
 * natural OKLCH axes, but the *amount* is measured in sRGB units so equal
 * magnitudes produce equal on-screen jumps regardless of the local Jacobian.
 *
 * The sRGB distance along an axis is monotone non-decreasing in the step size
 * until it saturates at the gamut boundary, so a bisection is exact up to the
 * tolerance. If the axis cannot move the colour at all (e.g. hue at zero
 * chroma) the step is zero; if it cannot reach `magnitude` even at full stretch
 * the step saturates at `AXIS_MAX_STEP`.
 */
export function solveAxisStepForMagnitude(
    color: OklchColor,
    axis: OperatorKind,
    magnitude: number,
): number {
    const target = Math.abs(magnitude);
    if (!Number.isFinite(target) || target <= 0) {
        return 0;
    }

    const direction = magnitude < 0 ? -1 : 1;
    const maxStep = AXIS_MAX_STEP[axis];
    const displacement = (step: number) =>
        srgbDistance(color, mutateOklch(color, { operator: axis, amount: direction * step }));

    const reach = displacement(maxStep);
    if (reach <= SRGB_EPSILON) {
        return 0;
    }
    if (reach <= target) {
        return direction * maxStep;
    }

    let lo = 0;
    let hi = maxStep;
    for (let iteration = 0; iteration < 48; iteration += 1) {
        const mid = (lo + hi) / 2;
        if (displacement(mid) < target) {
            lo = mid;
        } else {
            hi = mid;
        }
    }

    return direction * ((lo + hi) / 2);
}

export function mutateColor(value: string, operation: ColorOperator): string | null {
    const oklch = parseOklchColor(value);
    if (!oklch)
        return null;
    const next = mutateOklch(oklch, operation);
    return formatOklchColor(next);
}

export function canParseColor(value: string | null | undefined): value is string {
    return value !== null && value !== undefined && parseColor(value) !== null;
}

export function oklchChannelValue(color: OklchColor, operator: OperatorKind): number {
    if (operator === "hue")
        return normalizeHue(color.h);

    if (operator === "chroma")
        return clamp(color.c, OKLCH_CHANNEL_DOMAINS.chroma.min, OKLCH_CHANNEL_DOMAINS.chroma.max);

    return clamp(
        color.l,
        OKLCH_CHANNEL_DOMAINS.lightness.min,
        OKLCH_CHANNEL_DOMAINS.lightness.max,
    );
}

export function oklchOperatorProbabilities(color: OklchColor): OperatorProbabilities {
    const chroma = clamp(color.c, OKLCH_CHANNEL_DOMAINS.chroma.min, OKLCH_CHANNEL_DOMAINS.chroma.max);
    const hueProbability = Math.sqrt(chroma) / 2;
    const nonHueProbability = 0.5 - hueProbability / 2;

    return {
        lightness: nonHueProbability,
        chroma: nonHueProbability,
        hue: hueProbability,
    };
}

export function colorOperatorDistribution(
    color: OklchColor,
    radius: number,
    options: ColorOperatorDistributionOptions = {},
): Distribution<ColorOperator> {
    const support = options.support && options.support.length > 0
        ? options.support
        : [color];
    const candidates = colorOperatorCandidates(color, radius, {
        ...options,
        support,
    });

    return {
        sample(random?: RandomSource): ColorOperator | null {
            const candidate = weightedChoice(
                candidates.map((entry) => ({
                    value: entry,
                    weight: entry.weight,
                })),
                random,
            );
            if (!candidate)
                return null;

            const candidateRadius = operatorRadius(candidate.operator, radius, options.radii);
            if (candidate.operator === "hue") {
                return {
                    operator: candidate.operator,
                    amount: centeredUniform(candidateRadius, random),
                };
            }

            return {
                operator: candidate.operator,
                amount: centeredUniformInDomain(candidateRadius, candidate.domain, random),
            };
        },
    };
}

export function colorOperatorCandidates(
    color: OklchColor,
    radius: number,
    options: ColorOperatorDistributionOptions = {},
): ColorOperatorCandidate[] {
    const operators = options.operators ?? ["lightness", "chroma", "hue"];
    const support = options.support && options.support.length > 0
        ? options.support
        : [color];
    const probabilities = oklchOperatorProbabilities(color);

    return operators.flatMap((operator) => {
        const candidateRadius = operatorRadius(operator, radius, options.radii);
        const domain = colorOperatorAmountDomain(operator, candidateRadius, support);
        if (!domain)
            return [];

        return [{
            operator,
            domain,
            weight: probabilities[operator] * domainWeight(domain, candidateRadius),
        }];
    });
}

export function colorOperatorAmountDomain(
    operator: OperatorKind,
    radius: number,
    support: OklchColor[],
): NumericDomain | null {
    if (!Number.isFinite(radius) || radius <= 0)
        return null;

    if (operator === "hue")
        return { min: -radius, max: radius };

    return feasibleDeltaDomain(operator, support);
}

export function oklchChannelValueFromString(value: string, operator: OperatorKind): number | null {
    const color = parseOklchColor(value);
    if (!color)
        return null;

    return oklchChannelValue(color, operator);
}

export function normalizeCssColor(value: string): string | null {
    const trimmed = value.trim();
    if (
        trimmed.length === 0 ||
        trimmed === "inherit" ||
        trimmed === "initial" ||
        trimmed === "unset" ||
        trimmed.startsWith("var(")
    ) {
        return null;
    }

    if (RGB_TRIPLET_COMMA_RE.test(trimmed))
        return `rgb(${trimmed})`;

    if (RGB_TRIPLET_SPACE_RE.test(trimmed))
        return `rgb(${trimmed})`;

    return trimmed;
}

function parseColor(value: string) {
    const normalized = normalizeCssColor(value);
    if (!normalized)
        return null;
    return parse(normalized) ?? null;
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

function clampOklch(color: OklchColor): OklchColor {
    return {
        mode: "oklch",
        l: clamp(color.l, OKLCH_CHANNEL_DOMAINS.lightness.min, OKLCH_CHANNEL_DOMAINS.lightness.max),
        c: clamp(color.c, OKLCH_CHANNEL_DOMAINS.chroma.min, OKLCH_CHANNEL_DOMAINS.chroma.max),
        h: normalizeHue(color.h),
        alpha: color.alpha,
    };
}

function operatorRadius(
    operator: OperatorKind,
    radius: number,
    radii?: Partial<OperatorRadii>,
): number {
    return radii?.[operator] ?? radius;
}

function domainWeight(domain: NumericDomain, radius: number): number {
    const fullWidth = radius * 2;
    if (fullWidth <= 0)
        return 0;

    const interval = boundedCenteredInterval(radius, domain);
    return Math.max(0, Math.min(1, (interval.max - interval.min) / fullWidth));
}

function feasibleDeltaDomain(
    operator: BoundedOperatorKind,
    colors: OklchColor[],
): NumericDomain | null {
    const channelDomain = OKLCH_CHANNEL_DOMAINS[operator];
    let min = -Infinity;
    let max = Infinity;

    for (const color of colors) {
        const channelValue = oklchChannelValue(color, operator);

        min = Math.max(min, channelDomain.min - channelValue);
        max = Math.min(max, channelDomain.max - channelValue);
    }

    if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min)
        return null;

    return { min, max };
}

function normalizeHue(value: number): number {
    // JavaScript `%` is remainder (can be negative), not mathematical modulo.
    return ((value % 360) + 360) % 360;
}
