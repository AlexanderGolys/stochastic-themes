import type {
  PluginSettings,
  SamplerId,
  TargetId,
  TargetMode,
  TargetSettingsMap,
} from "./types";

const SAMPLER_IDS: SamplerId[] = [
  "weightedJointGaussian",
  "localRgbBall",
  "singleAxis",
];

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

const ALWAYS_TARGET_IDS = new Set<TargetId>([
  "background",
  "backgroundAlt",
  "accent",
  "selection",
  "border",
]);

const TARGET_MODES: TargetMode[] = ["always", "visible", "off"];

export function defaultTargetMode(id: TargetId): TargetMode {
  return ALWAYS_TARGET_IDS.has(id) ? "always" : "visible";
}

function defaultTargets(): TargetSettingsMap {
  return Object.fromEntries(
    TARGET_IDS.map((id) => [id, { mode: defaultTargetMode(id), weight: 1 }]),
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
  sampler: {
    active: "singleAxis",
    rgbStep: 0.05,
    jointScale: 1.2,
  },
  targets: defaultTargets(),
};

export function normalizeSettings(value: unknown): PluginSettings {
  const incoming = isRecord(value) ? value : {};
  const operators = isRecord(incoming.operatorRadii)
    ? incoming.operatorRadii
    : {};
  const sampler = isRecord(incoming.sampler) ? incoming.sampler : {};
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
    sampler: {
      active: asSamplerId(sampler.active, DEFAULT_SETTINGS.sampler.active),
      rgbStep: asPositiveNumber(sampler.rgbStep, DEFAULT_SETTINGS.sampler.rgbStep),
      jointScale: asPositiveNumber(
        sampler.jointScale,
        DEFAULT_SETTINGS.sampler.jointScale,
      ),
    },
    targets: Object.fromEntries(
      TARGET_IDS.map((id) => {
        const target = isRecord(incomingTargets[id])
          ? incomingTargets[id]
          : undefined;
        const legacyEnabled = asBoolean(target?.enabled, true);
        return [id, {
          mode: asTargetMode(
            target?.mode,
            legacyEnabled ? defaultTargetMode(id) : "off",
          ),
          weight: asPositiveNumber(target?.weight, 1),
        }];
      }),
    ) as TargetSettingsMap,
  };
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asSamplerId(value: unknown, fallback: SamplerId): SamplerId {
  return typeof value === "string" && SAMPLER_IDS.includes(value as SamplerId)
    ? (value as SamplerId)
    : fallback;
}

function asTargetMode(value: unknown, fallback: TargetMode): TargetMode {
  return typeof value === "string" && TARGET_MODES.includes(value as TargetMode)
    ? (value as TargetMode)
    : fallback;
}

function asPositiveNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
