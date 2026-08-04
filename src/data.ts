import { DEFAULT_SETTINGS, normalizeSettings } from "./settings";
import type {
    AcceptedSnapshot,
    DeformationStep,
    Overlay,
    PluginData,
} from "./types";

const AXES = new Set(["hue", "chroma", "lightness"]);

export function normalizePluginData(value: unknown): PluginData {
    const incoming = isRecord(value) ? value : {};

    return {
        settings: normalizeSettings(incoming.settings ?? DEFAULT_SETTINGS),
        overlay: normalizeOverlay(incoming.overlay),
        history: normalizeHistory(incoming.history),
        activeDecisionId:
            typeof incoming.activeDecisionId === "string"
                ? incoming.activeDecisionId
                : null,
    };
}

function normalizeOverlay(value: unknown): Overlay {
    if (!isRecord(value))
        return {};

    return Object.fromEntries(
        Object.entries(value).filter(
            (entry): entry is [string, string] => {
                const [key, color] = entry;
                return key.startsWith("--") && typeof color === "string" && color.length > 0;
            },
        ),
    );
}

function normalizeHistory(value: unknown): AcceptedSnapshot[] {
    if (!Array.isArray(value))
        return [];

    const records = value.filter(isSnapshotRecord);
    return records.map((record, index) =>
        normalizeSnapshot(record, records[index - 1] ?? null),
    );
}

/**
 * Accept both the current shape and legacy single-axis snapshots. Only the id,
 * timestamp and before/after overlays are load-bearing for replaying state; the
 * deformation metadata (`samplerId`, `label`, `steps`) is cosmetic and is
 * synthesised for older records that predate it.
 */
function normalizeSnapshot(
    record: Record<string, unknown>,
    previous: Record<string, unknown> | null,
): AcceptedSnapshot {
    const parentId =
        typeof record.parentId === "string" || record.parentId === null
            ? (record.parentId as string | null)
            : (typeof previous?.id === "string" ? (previous.id as string) : null);

    return {
        id: record.id as string,
        parentId,
        acceptedAt: record.acceptedAt as number,
        samplerId:
            typeof record.samplerId === "string"
                ? (record.samplerId as AcceptedSnapshot["samplerId"])
                : "singleAxis",
        label: legacyLabel(record),
        steps: Array.isArray(record.steps)
            ? record.steps.filter(isStep)
            : [],
        before: record.before as AcceptedSnapshot["before"],
        after: record.after as AcceptedSnapshot["after"],
    };
}

function legacyLabel(record: Record<string, unknown>): string {
    if (typeof record.label === "string" && record.label.length > 0)
        return record.label;

    if (typeof record.targetLabel === "string" && typeof record.operator === "string")
        return `${record.targetLabel} ${record.operator}`;

    return "Imported state";
}

function isStep(value: unknown): value is DeformationStep {
    return (
        isRecord(value) &&
        typeof value.targetId === "string" &&
        typeof value.targetLabel === "string" &&
        typeof value.axis === "string" &&
        AXES.has(value.axis) &&
        typeof value.magnitude === "number"
    );
}

function isSnapshotRecord(value: unknown): value is Record<string, unknown> {
    if (!isRecord(value))
        return false;

    return (
        typeof value.id === "string" &&
        typeof value.acceptedAt === "number" &&
        isRecord(value.before) &&
        isRecord(value.after)
    );
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}
