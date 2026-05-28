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

export interface TargetSettings {
  enabled: boolean;
}

export type TargetSettingsMap = Record<TargetId, TargetSettings>;

export interface PluginSettings {
  proposeOnStartup: boolean;
  autoPropose: boolean;
  intervalMs: number;
  timeoutMs: number;
  historyLimit: number;
  operatorRadii: OperatorRadii;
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

export interface MutationDelta {
  operator: OperatorKind;
  amount: number;
}

export interface Proposal {
  id: string;
  createdAt: number;
  expiresAt: number;
  targetId: TargetId;
  targetLabel: string;
  variables: string[];
  operator: OperatorKind;
  amount: number;
  before: Overlay;
  overlay: Overlay;
}

export interface AcceptedSnapshot {
  id: string;
  parentId: string | null;
  acceptedAt: number;
  targetId: TargetId;
  targetLabel: string;
  operator: OperatorKind;
  amount: number;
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
