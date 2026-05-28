import type { PluginSettings, TargetId, TargetSettingsMap } from "./types";

export const TARGET_IDS: TargetId[] = [
  "background",
  "backgroundAlt",
  "accent",
  "selection",
  "border",
  "heading1",
  "heading2",
  "heading3",
  "heading4",
  "heading5",
  "heading6",
  "emphasis",
  "links",
  "code",
  "blockquote",
  "tags",
  "checkboxes",
];

function defaultTargets(): TargetSettingsMap {
  return Object.fromEntries(
    TARGET_IDS.map((id) => [id, { enabled: true }]),
  ) as TargetSettingsMap;
}

export const DEFAULT_SETTINGS: PluginSettings = {
  proposeOnStartup: true,
  autoPropose: true,
  intervalMs: 5 * 60 * 1000,
  timeoutMs: 45 * 1000,
  historyLimit: 100,
  operatorRadii: {
    hueDegrees: 18,
    chroma: 0.025,
    lightness: 0.02,
  },
  targets: defaultTargets(),
};

export function normalizeSettings(value: unknown): PluginSettings {
  const incoming = isRecord(value) ? value : {};
  const operators = isRecord(incoming.operatorRadii)
    ? incoming.operatorRadii
    : {};
  const incomingTargets = isRecord(incoming.targets) ? incoming.targets : {};

  return {
    proposeOnStartup: asBoolean(
      incoming.proposeOnStartup,
      DEFAULT_SETTINGS.proposeOnStartup,
    ),
    autoPropose: asBoolean(incoming.autoPropose, DEFAULT_SETTINGS.autoPropose),
    intervalMs: asPositiveNumber(
      incoming.intervalMs,
      DEFAULT_SETTINGS.intervalMs,
    ),
    timeoutMs: asPositiveNumber(incoming.timeoutMs, DEFAULT_SETTINGS.timeoutMs),
    historyLimit: Math.max(
      1,
      Math.floor(asPositiveNumber(incoming.historyLimit, DEFAULT_SETTINGS.historyLimit)),
    ),
    operatorRadii: {
      hueDegrees: asPositiveNumber(
        operators.hueDegrees,
        DEFAULT_SETTINGS.operatorRadii.hueDegrees,
      ),
      chroma: asPositiveNumber(
        operators.chroma,
        DEFAULT_SETTINGS.operatorRadii.chroma,
      ),
      lightness: asPositiveNumber(
        operators.lightness,
        DEFAULT_SETTINGS.operatorRadii.lightness,
      ),
    },
    targets: Object.fromEntries(
      TARGET_IDS.map((id) => {
        const target = isRecord(incomingTargets[id])
          ? incomingTargets[id]
          : undefined;
        return [id, { enabled: asBoolean(target?.enabled, true) }];
      }),
    ) as TargetSettingsMap,
  };
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asPositiveNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
