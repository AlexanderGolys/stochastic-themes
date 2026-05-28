import { DEFAULT_SETTINGS, normalizeSettings } from "./settings";
import type { AcceptedSnapshot, Overlay, PluginData } from "./types";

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
  if (!isRecord(value)) {
    return {};
  }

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
  if (!Array.isArray(value)) {
    return [];
  }

  const snapshots = value.filter(isSnapshot);
  return snapshots.map((snapshot, index) => ({
    ...snapshot,
    parentId:
      typeof snapshot.parentId === "string" || snapshot.parentId === null
        ? snapshot.parentId
        : (snapshots[index - 1]?.id ?? null),
  }));
}

function isSnapshot(value: unknown): value is AcceptedSnapshot {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.id === "string" &&
    typeof value.acceptedAt === "number" &&
    typeof value.targetId === "string" &&
    typeof value.targetLabel === "string" &&
    typeof value.operator === "string" &&
    typeof value.amount === "number" &&
    isRecord(value.before) &&
    isRecord(value.after)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
