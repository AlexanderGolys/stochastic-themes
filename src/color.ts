import { converter, formatHex, parse } from "culori";

import type { MutationDelta } from "./types";
import type { NumericDomain } from "./random";
import type { OperatorKind } from "./types";

interface OklchColor {
    [channel: string]: number | string | undefined;
    mode: "oklch";
    l: number;
    c: number;
    h?: number;
    alpha?: number;
}

const toOklch = converter("oklch");
const toRgb = converter("rgb");

export const OKLCH_CHANNEL_DOMAINS: Record<Exclude<OperatorKind, "hue">, NumericDomain> = {
    chroma: { min: 0, max: 0.4 },
    lightness: { min: 0, max: 1 },
};

export function mutateColor(value: string, delta: MutationDelta): string | null {
    const color = parseColor(value);
    if (!color)
        return null;

    const oklch = toOklch(color) as OklchColor | undefined;

    if (!oklch || typeof oklch.l !== "number" || typeof oklch.c !== "number")
        return null;

    const next: OklchColor = {
        mode: "oklch",
        l: clamp(oklch.l, 0, 1),
        c: clamp(oklch.c, 0, 0.4),
        h: normalizeHue(oklch.h ?? 0),
        alpha: oklch.alpha,
    };

    if (delta.operator === "hue") {
        next.h = normalizeHue((next.h ?? 0) + delta.amount);
    } else if (delta.operator === "chroma") {
        next.c = clamp(next.c + delta.amount, 0, 0.4);
    } else {
        next.l = clamp(next.l + delta.amount, 0, 1);
    }

    const rgb = toRgb(next);
    return rgb ? formatHex(rgb) : null;
}

export function canParseColor(value: string | null | undefined): value is string {
    return value !== null && value !== undefined && parseColor(value) !== null;
}

export function oklchChannelValue(
    value: string,
    operator: OperatorKind,
): number | null {
    const color = parseColor(value);
    if (!color)
        return null;

    const oklch = toOklch(color) as OklchColor | undefined;
    if (!oklch || typeof oklch.l !== "number" || typeof oklch.c !== "number")
        return null;

    if (operator === "hue")
        return normalizeHue(oklch.h ?? 0);

    if (operator === "chroma")
        return clamp(oklch.c, OKLCH_CHANNEL_DOMAINS.chroma.min, OKLCH_CHANNEL_DOMAINS.chroma.max);

    return clamp(
        oklch.l,
        OKLCH_CHANNEL_DOMAINS.lightness.min,
        OKLCH_CHANNEL_DOMAINS.lightness.max,
    );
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

    if (/^\d+(\.\d+)?\s*,\s*\d+(\.\d+)?\s*,\s*\d+(\.\d+)?$/.test(trimmed))
        return `rgb(${trimmed})`;

    if (/^\d+(\.\d+)?\s+\d+(\.\d+)?\s+\d+(\.\d+)?$/.test(trimmed))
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

function normalizeHue(value: number): number {
    return ((value % 360) + 360) % 360;
}
