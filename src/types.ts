export type Overlay = Record<string, string>;

export type OperatorKind = "hue" | "chroma" | "lightness";

export type TargetId =
  | "background"
  | "backgroundAlt"
  | "accent"
  | "selection"
  | "border"
  | "heading1"
  | "heading2"
  | "heading3"
  | "heading4"
  | "heading5"
  | "heading6"
  | "emphasis"
  | "links"
  | "code"
  | "blockquote"
  | "tags"
  | "checkboxes";

export interface OperatorRadii {
  hueDegrees: number;
  chroma: number;
  lightness: number;
}

export type TargetMode = "always" | "visible" | "off";
export type SamplingTargetState = "active" | "inactive" | "off";

export interface TargetSettings {
  mode: TargetMode;
  /** Relative sampling probability after the visibility gate succeeds. */
  weight: number;
}

export type TargetSettingsMap = Record<TargetId, TargetSettings>;

/**
 * Identifies the active distribution (pdf) over deformations. New experiments
 * are added by registering another id here plus an entry in `SAMPLERS`; the
 * rest of the pipeline is sampler-agnostic.
 */
export type SamplerId = "weightedJointGaussian" | "localRgbBall" | "singleAxis";

export interface SamplerSettings {
  /** Which deformation distribution is currently active. */
  active: SamplerId;
  /**
   * Base sRGB-L2 displacement scale (the unit in which every magnitude below is
   * measured). Roughly "how big a typical accepted nudge looks on screen".
   */
  rgbStep: number;
  /** Variance scale `c` for the weight-conditioned joint Gaussian. */
  jointScale: number;
}

export interface PluginSettings {
  proposeOnStartup: boolean;
  autoPropose: boolean;
  intervalMs: number;
  timeoutMs: number;
  historyLimit: number;
  operatorRadii: OperatorRadii;
  sampler: SamplerSettings;
  targets: TargetSettingsMap;
}

export interface TargetGroup {
  id: TargetId;
  label: string;
  variables: string[];
  structural: boolean;
  selectors?: string[];
  fallbackProperty: "color" | "backgroundColor" | "borderColor";
  operators: OperatorKind[];
}

export interface ColorOperator {
  operator: OperatorKind;
  amount: number;
}

/**
 * One axis of one colour group moving by a signed sRGB-L2 magnitude. A
 * deformation is a (sparse) vector of these over the R^3N grid of
 * groups × {hue, chroma, lightness}.
 */
export interface DeformationStep {
  targetId: TargetId;
  targetLabel: string;
  axis: OperatorKind;
  magnitude: number;
}

/** Shared description of a sampled deformation, attached to proposals and history. */
export interface DeformationRecord {
  samplerId: SamplerId;
  label: string;
  steps: DeformationStep[];
}

export interface Proposal extends DeformationRecord {
  id: string;
  createdAt: number;
  expiresAt: number;
  variables: string[];
  before: Overlay;
  overlay: Overlay;
}

export interface AcceptedSnapshot extends DeformationRecord {
  id: string;
  parentId: string | null;
  acceptedAt: number;
  before: Overlay;
  after: Overlay;
}

export interface PluginData {
  settings: PluginSettings;
  overlay: Overlay;
  history: AcceptedSnapshot[];
  activeDecisionId: string | null;
}

export interface ResolvedVariable {
  variable: string;
  value: string | null;
}

export interface ThemeExport {
  themeName: string;
  css: string;
}
