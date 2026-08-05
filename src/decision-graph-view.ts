import { ItemView, Menu, WorkspaceLeaf } from "obsidian";

import { parseOklchColor, srgbDistance } from "./color";
import {
  ROOT_DECISION_ID,
  type DecisionColorChange,
  type DecisionTreeLayout,
  type LaidOutNode,
} from "./decision-graph";
import type { SamplingTargetStatus } from "./engine";
import type StochasticThemesPlugin from "./main";
import { TARGET_GROUPS } from "./targets";
import type { OperatorKind, TargetId } from "./types";

export const DECISION_GRAPH_VIEW_TYPE = "stochastic-themes-decision-graph";

const SVG_NS = "http://www.w3.org/2000/svg";
const NODE_RADIUS = 13;
const COL_WIDTH = 52;
const ROW_HEIGHT = 50;
const TREE_PADDING = 22;
const AXES: { id: OperatorKind; short: string; label: string }[] = [
  { id: "lightness", short: "L", label: "Lightness" },
  { id: "chroma", short: "C", label: "Chroma" },
  { id: "hue", short: "H", label: "Hue" },
];
const OUTLINE_TARGETS = new Set<TargetId>(["accent", "selection", "links"]);

interface ChangePreview {
  targetId: TargetId;
  label: string;
  before: string;
  after: string;
  magnitude: number;
}

export class DecisionGraphView extends ItemView {
  private countdownEl: HTMLElement | null = null;
  private distributionEl: HTMLElement | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly plugin: StochasticThemesPlugin,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return DECISION_GRAPH_VIEW_TYPE;
  }

  getDisplayText(): string {
    return "Stochastic decisions";
  }

  getIcon(): string {
    return "git-branch";
  }

  async onOpen(): Promise<void> {
    this.render();
    this.registerInterval(window.setInterval(() => {
      this.updateCountdown();
      if (!this.distributionEl?.contains(document.activeElement)) {
        this.updateDistribution();
      }
    }, 1000));
  }

  render(): void {
    const layout = this.plugin.getDecisionTreeLayout();
    const selectedId = this.plugin.getSelectedDecisionId();
    const details = this.plugin.getDecisionStateDetails();

    this.contentEl.empty();
    this.contentEl.addClass("stochastic-themes-graph");

    const header = this.contentEl.createDiv({ cls: "stochastic-themes-graph-header" });
    header.createEl("h3", { text: "Decision graph" });
    header.createEl("p", {
      text: "Click a node to restore it. Right-click for branch actions.",
    });

    const treeSection = this.contentEl.createDiv({ cls: "stochastic-themes-panel" });
    treeSection.createEl("h4", { text: "History" });
    this.renderTreeGraph(treeSection, layout, selectedId);

    const changesSection = this.contentEl.createDiv({ cls: "stochastic-themes-panel" });
    changesSection.createEl("h4", { text: "Changes" });
    changesSection.createDiv({ cls: "stochastic-themes-state-title", text: details.label });
    this.renderChangePreview(changesSection, "From root", changePreviews(details.changes));
    this.renderChangePreview(changesSection, "Latest step", changePreviews(details.stepChanges));

    const deformationSection = this.contentEl.createDiv({ cls: "stochastic-themes-panel" });
    deformationSection.createEl("h4", { text: "Current deformation" });
    this.renderDeformationEditor(deformationSection);
    this.renderControlBar(deformationSection);

    const distributionSection = this.contentEl.createDiv({ cls: "stochastic-themes-panel" });
    distributionSection.createEl("h4", { text: "Sampling distribution" });
    distributionSection.createEl("p", {
      cls: "stochastic-themes-sampling-help",
      text: "Visibility is a binary gate. These weights control only relative sampling frequency.",
    });
    this.distributionEl = distributionSection.createDiv();
    this.updateDistribution();
  }

  private renderTreeGraph(
    parent: HTMLElement,
    layout: DecisionTreeLayout,
    selectedId: string,
  ): void {
    const maxX = layout.nodes.reduce((max, node) => Math.max(max, node.x), 0);
    const width = TREE_PADDING * 2 + maxX * COL_WIDTH;
    const height = TREE_PADDING * 2 + (layout.rows - 1) * ROW_HEIGHT;
    const scroll = parent.createDiv({ cls: "stochastic-themes-tree-scroll" });
    const canvas = scroll.createDiv({ cls: "stochastic-themes-tree-canvas" });
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const positionOf = (node: LaidOutNode) => ({
      x: TREE_PADDING + node.x * COL_WIDTH,
      y: TREE_PADDING + node.y * ROW_HEIGHT,
    });
    const byId = new Map(layout.nodes.map((node) => [node.node.id, node]));
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    svg.classList.add("stochastic-themes-tree-edges");

    for (const laid of layout.nodes) {
      if (!laid.node.parentId) continue;
      const parentNode = byId.get(laid.node.parentId);
      if (!parentNode) continue;
      const from = positionOf(parentNode);
      const to = positionOf(laid);
      const midY = (from.y + to.y) / 2;
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute(
        "d",
        `M ${from.x} ${from.y} C ${from.x} ${midY}, ${to.x} ${midY}, ${to.x} ${to.y}`,
      );
      path.classList.add("stochastic-themes-tree-edge");
      svg.appendChild(path);
    }
    canvas.appendChild(svg);

    for (const laid of layout.nodes) {
      const { x, y } = positionOf(laid);
      const marker = canvas.createEl("button", { cls: "stochastic-themes-graph-marker" });
      marker.type = "button";
      marker.style.left = `${x - NODE_RADIUS}px`;
      marker.style.top = `${y - NODE_RADIUS}px`;
      marker.style.width = `${NODE_RADIUS * 2}px`;
      marker.style.height = `${NODE_RADIUS * 2}px`;
      marker.toggleClass("is-selected", laid.node.id === selectedId);
      marker.setAttribute("aria-label", laid.node.label);
      marker.setAttribute("title", `${laid.node.label} — ${laid.node.detail}`);

      const fill = laid.node.swatches[0]?.after;
      const outlineVariables = new Set(
        TARGET_GROUPS
          .filter((target) =>
            OUTLINE_TARGETS.has(target.id) && laid.node.targetIds.includes(target.id),
          )
          .flatMap((target) => target.variables),
      );
      const outlineFill = laid.node.swatches.find(
        (swatch) => outlineVariables.has(swatch.variable),
      )?.after;
      if (laid.node.id === ROOT_DECISION_ID) {
        marker.addClass("is-root");
      } else if (outlineFill) {
        marker.addClass("is-outline-color");
        marker.style.borderColor = outlineFill;
      } else if (fill) {
        marker.style.backgroundColor = fill;
      }
      marker.setText(markerText(laid));
      marker.addEventListener("click", () => void this.plugin.selectDecisionState(laid.node.id));
      marker.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        this.showNodeMenu(event, laid.node.id);
      });
    }
  }

  private showNodeMenu(event: MouseEvent, id: string): void {
    const isRoot = id === ROOT_DECISION_ID;
    const menu = new Menu();
    menu.addItem((item) => item.setTitle("Restore here").setIcon("history").onClick(
      () => void this.plugin.selectDecisionState(id),
    ));
    menu.addItem((item) => item.setTitle("Resample from here").setIcon("dice").onClick(
      () => void this.plugin.resampleFromDecision(id),
    ));
    menu.addItem((item) => item.setTitle("Duplicate").setIcon("copy").setDisabled(isRoot).onClick(
      () => void this.plugin.duplicateDecisionNode(id),
    ));
    menu.addItem((item) => item.setTitle("Make root").setIcon("git-branch-plus").setDisabled(isRoot).onClick(
      () => void this.plugin.makeRootDecisionNode(id),
    ));
    menu.addSeparator();
    menu.addItem((item) => item.setTitle("Delete branch").setIcon("trash").setDisabled(isRoot).onClick(
      () => void this.plugin.deleteDecisionNode(id),
    ));
    menu.showAtMouseEvent(event);
  }

  private renderChangePreview(
    parent: HTMLElement,
    title: string,
    previews: ChangePreview[],
  ): void {
    const block = parent.createDiv({ cls: "stochastic-themes-preview-block" });
    block.createDiv({ cls: "stochastic-themes-change-title", text: title });
    if (previews.length === 0) {
      block.createDiv({ cls: "stochastic-themes-empty", text: "No color changes." });
      return;
    }
    const max = Math.max(...previews.map((preview) => preview.magnitude), 1e-6);
    const row = block.createDiv({ cls: "stochastic-themes-change-glyphs" });
    for (const preview of previews) {
      const normalized = Math.sqrt(preview.magnitude / max);
      const size = Math.round(20 + normalized * 24);
      const item = row.createDiv({ cls: "stochastic-themes-change-glyph-item" });
      const outer = item.createDiv({ cls: "stochastic-themes-change-glyph" });
      outer.style.width = `${size}px`;
      outer.style.height = `${size}px`;
      outer.style.backgroundColor = preview.before;
      outer.setAttribute(
        "title",
        `${preview.label}: ${(preview.magnitude * 100).toFixed(1)}% sRGB displacement`,
      );
      const gap = outer.createDiv({ cls: "stochastic-themes-change-glyph-gap" });
      const core = gap.createDiv({ cls: "stochastic-themes-change-glyph-core" });
      core.style.backgroundColor = preview.after;
      item.createDiv({ cls: "stochastic-themes-change-glyph-label", text: preview.label });
    }
  }

  private renderDeformationEditor(parent: HTMLElement): void {
    const layout = parent.createDiv({ cls: "stochastic-themes-editor-layout" });
    const sliders = layout.createDiv({ cls: "stochastic-themes-deformation-groups" });
    const groups = this.plugin.getDeformationEditorGroups();
    if (groups.length === 0) {
      sliders.createDiv({ cls: "stochastic-themes-empty", text: "No groups in this deformation." });
    }

    const limit = this.plugin.getDeformationSliderLimit();
    const step = Math.max(limit / 100, 0.0001);
    for (const group of groups) {
      const item = sliders.createDiv({ cls: "stochastic-themes-deformation-group" });
      const heading = item.createDiv({ cls: "stochastic-themes-deformation-heading" });
      heading.createSpan({ text: group.target.label });
      const remove = heading.createEl("button", {
        cls: "stochastic-themes-icon-button",
        text: "×",
        attr: { "aria-label": `Remove ${group.target.label}` },
      });
      remove.type = "button";
      remove.addEventListener("click", () => this.plugin.removeDeformationGroup(group.target.id));

      for (const axis of AXES) {
        const sliderRow = item.createDiv({ cls: "stochastic-themes-axis-row" });
        sliderRow.createEl("label", { text: axis.short, attr: { title: axis.label } });
        const slider = sliderRow.createEl("input", {
          type: "range",
          attr: {
            min: String(-limit),
            max: String(limit),
            step: String(step),
            value: String(group.magnitudes[axis.id] ?? 0),
            "aria-label": `${group.target.label} ${axis.label}`,
          },
        });
        const value = sliderRow.createSpan({ cls: "stochastic-themes-axis-value" });
        const updateValue = () => value.setText(formatSigned(Number(slider.value)));
        updateValue();
        slider.addEventListener("input", () => {
          updateValue();
          this.plugin.setDeformationMagnitude(group.target.id, axis.id, Number(slider.value));
        });
      }
    }

    const activeIds = new Set(groups.map((group) => group.target.id));
    const dormant = this.plugin.getSamplingTargetStatuses().filter(
      (status) => status.state === "active" && !activeIds.has(status.target.id),
    );
    const names = layout.createDiv({ cls: "stochastic-themes-dormant-groups" });
    if (dormant.length > 0) {
      names.createDiv({ cls: "stochastic-themes-mini-title", text: "Add group" });
      for (const status of dormant) {
        const button = names.createEl("button", {
          cls: "stochastic-themes-name-button",
          text: status.target.label,
        });
        button.type = "button";
        button.addEventListener("click", () => this.plugin.addDeformationGroup(status.target.id));
      }
    }
  }

  private updateDistribution(): void {
    if (!this.distributionEl) return;
    const statuses = this.plugin.getSamplingTargetStatuses();
    this.distributionEl.empty();
    const layout = this.distributionEl.createDiv({ cls: "stochastic-themes-distribution-layout" });
    const active = layout.createDiv({ cls: "stochastic-themes-distribution-active" });
    for (const status of statuses.filter((item) => item.state === "active")) {
      this.renderWeightSlider(active, status);
    }
    if (active.childElementCount === 0) {
      active.createDiv({ cls: "stochastic-themes-empty", text: "No active groups." });
    }

    const names = layout.createDiv({ cls: "stochastic-themes-distribution-names" });
    const inactive = statuses.filter((item) => item.state === "inactive");
    const off = statuses.filter((item) => item.state === "off");
    for (const status of inactive) {
      names.createDiv({ cls: "stochastic-themes-target-name is-inactive", text: status.target.label });
    }
    for (const status of off) {
      names.createDiv({ cls: "stochastic-themes-target-name is-off", text: status.target.label });
    }
  }

  private renderWeightSlider(parent: HTMLElement, status: SamplingTargetStatus): void {
    const row = parent.createDiv({ cls: "stochastic-themes-weight-row" });
    row.createEl("label", { text: status.target.label });
    const slider = row.createEl("input", {
      type: "range",
      attr: {
        min: "0.1",
        max: String(Math.max(5, status.weight * 1.2)),
        step: "0.1",
        value: String(status.weight),
        "aria-label": `${status.target.label} sampling weight`,
      },
    });
    const value = row.createSpan({ cls: "stochastic-themes-axis-value", text: status.weight.toFixed(1) });
    slider.addEventListener("input", () => value.setText(Number(slider.value).toFixed(1)));
    slider.addEventListener("change", () => {
      void this.plugin.setTargetWeight(status.target.id, Number(slider.value));
    });
  }

  private renderControlBar(parent: HTMLElement): void {
    const hasProposal = this.plugin.hasActiveProposal();
    const bar = parent.createDiv({ cls: "stochastic-themes-controls" });
    const buttons = bar.createDiv({ cls: "stochastic-themes-control-buttons" });
    const discard = this.actionButton(buttons, "Discard", () => this.plugin.discardProposal());
    discard.disabled = !hasProposal;
    const toggle = this.actionButton(
      buttons,
      this.plugin.areEffectsVisible() ? "Hide" : "Show",
      () => this.plugin.toggleEffect(),
    );
    toggle.disabled = !hasProposal;
    const accept = this.actionButton(
      buttons,
      "Accept",
      () => void this.plugin.acceptCurrentProposal(),
    );
    accept.disabled = !this.plugin.canAcceptProposal();
    accept.addClass("mod-cta");
    this.countdownEl = bar.createDiv({ cls: "stochastic-themes-countdown" });
    this.updateCountdown();
  }

  private actionButton(
    parent: HTMLElement,
    text: string,
    onClick: () => void,
  ): HTMLButtonElement {
    const button = parent.createEl("button", { cls: "stochastic-themes-action", text });
    button.type = "button";
    button.addEventListener("click", onClick);
    return button;
  }

  private updateCountdown(): void {
    if (!this.countdownEl) return;
    const ms = this.plugin.getAutoProposeCountdownMs();
    this.countdownEl.setText(
      ms === null ? "Auto changes off" : `Next change in ${formatDuration(ms)}`,
    );
  }
}

function changePreviews(changes: DecisionColorChange[]): ChangePreview[] {
  const previews: ChangePreview[] = [];
  for (const target of TARGET_GROUPS) {
    const candidates = changes.flatMap((change) => {
      if (!target.variables.includes(change.variable) || !change.before || !change.after) return [];
      const before = parseOklchColor(change.before);
      const after = parseOklchColor(change.after);
      return before && after
        ? [{ before: change.before, after: change.after, magnitude: srgbDistance(before, after) }]
        : [];
    });
    candidates.sort((left, right) => right.magnitude - left.magnitude);
    const representative = candidates[0];
    if (representative && representative.magnitude > 0) {
      previews.push({ targetId: target.id, label: target.label, ...representative });
    }
  }
  return previews.sort((left, right) => right.magnitude - left.magnitude);
}

function markerText(laid: LaidOutNode): string {
  if (laid.node.id === ROOT_DECISION_ID) return "★";
  return laid.node.label.match(/^(\d+)/)?.[1] ?? "";
}

function formatSigned(value: number): string {
  return `${value >= 0 ? "+" : ""}${(value * 100).toFixed(1)}%`;
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
