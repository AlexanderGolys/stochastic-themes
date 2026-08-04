import { ItemView, Menu, WorkspaceLeaf } from "obsidian";

import {
  ROOT_DECISION_ID,
  type DecisionPathInfo,
  type DecisionTreeLayout,
  type GroupChangeChain,
  type LaidOutNode,
} from "./decision-graph";
import type StochasticThemesPlugin from "./main";

export const DECISION_GRAPH_VIEW_TYPE = "stochastic-themes-decision-graph";

const SVG_NS = "http://www.w3.org/2000/svg";
const NODE_RADIUS = 13;
const COL_WIDTH = 52;
const ROW_HEIGHT = 50;
const TREE_PADDING = 22;
const MAX_NODE_SWATCHES = 6;

export class DecisionGraphView extends ItemView {
  private countdownEl: HTMLElement | null = null;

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
    // Tick the auto-propose countdown without rebuilding the whole panel.
    this.registerInterval(window.setInterval(() => this.updateCountdown(), 1000));
  }

  render(): void {
    const layout = this.plugin.getDecisionTreeLayout();
    const selectedId = this.plugin.getSelectedDecisionId();
    const pathInfo = this.plugin.getDecisionPathInfo();
    const selectedLabel = this.plugin.getDecisionStateDetails().label;

    this.contentEl.empty();
    this.contentEl.addClass("stochastic-themes-graph");

    const header = this.contentEl.createDiv({ cls: "stochastic-themes-graph-header" });
    header.createEl("h3", { text: "Decision graph" });
    header.createEl("p", {
      text: "Click a node to restore it. Right-click to resample, duplicate, or delete.",
    });

    this.renderActions();

    const treeSection = this.contentEl.createDiv({ cls: "stochastic-themes-panel" });
    treeSection.createEl("h4", { text: "History" });
    this.renderTreeGraph(treeSection, layout, selectedId);

    const stateSection = this.contentEl.createDiv({ cls: "stochastic-themes-panel" });
    stateSection.createEl("h4", { text: "Selected state" });
    stateSection.createDiv({ cls: "stochastic-themes-state-title", text: selectedLabel });
    this.renderChains(stateSection, pathInfo.chains);
    this.renderStats(stateSection, pathInfo);

    this.renderControlBar();
  }

  // --- top action bar ------------------------------------------------------ //

  private renderActions(): void {
    const bar = this.contentEl.createDiv({ cls: "stochastic-themes-actions" });
    this.actionButton(bar, "Save snippet", () => void this.plugin.saveSnippet());
    this.actionButton(bar, "Export color scheme", () => void this.plugin.exportColorScheme());
    this.actionButton(bar, "Hard reset", () => void this.plugin.hardReset()).addClass("mod-warning");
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

  // --- tree as a node-and-edge graph --------------------------------------- //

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
      const parentId = laid.node.parentId;
      if (!parentId) {
        continue;
      }
      const parentNode = byId.get(parentId);
      if (!parentNode) {
        continue;
      }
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
      if (fill) {
        marker.style.backgroundColor = fill;
      } else {
        marker.addClass("is-root");
      }
      marker.setText(markerText(laid));

      marker.addEventListener("click", () => {
        void this.plugin.selectDecisionState(laid.node.id);
      });
      marker.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        this.showNodeMenu(event, laid.node.id);
      });
    }
  }

  private showNodeMenu(event: MouseEvent, id: string): void {
    const isRoot = id === ROOT_DECISION_ID;
    const menu = new Menu();

    menu.addItem((item) =>
      item.setTitle("Restore here").setIcon("history").onClick(() => {
        void this.plugin.selectDecisionState(id);
      }),
    );
    menu.addItem((item) =>
      item.setTitle("Resample from here").setIcon("dice").onClick(() => {
        void this.plugin.resampleFromDecision(id);
      }),
    );
    menu.addItem((item) =>
      item.setTitle("Duplicate").setIcon("copy").setDisabled(isRoot).onClick(() => {
        void this.plugin.duplicateDecisionNode(id);
      }),
    );
    menu.addItem((item) =>
      item.setTitle("Make root").setIcon("git-branch-plus").setDisabled(isRoot).onClick(() => {
        void this.plugin.makeRootDecisionNode(id);
      }),
    );
    menu.addSeparator();
    menu.addItem((item) =>
      item.setTitle("Delete branch").setIcon("trash").setDisabled(isRoot).onClick(() => {
        void this.plugin.deleteDecisionNode(id);
      }),
    );

    menu.showAtMouseEvent(event);
  }

  // --- per-group colour evolution ------------------------------------------ //

  private renderChains(parent: HTMLElement, chains: GroupChangeChain[]): void {
    parent.createDiv({ cls: "stochastic-themes-change-title", text: "Color evolution" });

    if (chains.length === 0) {
      parent.createDiv({ cls: "stochastic-themes-empty", text: "No color changes yet." });
      return;
    }

    const list = parent.createDiv({ cls: "stochastic-themes-chains" });
    for (const chain of chains) {
      const row = list.createDiv({ cls: "stochastic-themes-chain" });
      row.createDiv({ cls: "stochastic-themes-chain-label", text: chain.targetLabel });

      const track = row.createDiv({ cls: "stochastic-themes-chain-track" });
      chain.stages.forEach((color, index) => {
        if (index > 0) {
          track.createSpan({
            cls: "stochastic-themes-chain-arrow",
            text: `→ ${formatPercent(chain.magnitudesPct[index - 1] ?? 0)}`,
          });
        }
        const swatch = track.createSpan({ cls: "stochastic-themes-swatch" });
        swatch.style.backgroundColor = color;
        swatch.setAttribute("title", color);
      });
    }
  }

  // --- statistics ---------------------------------------------------------- //

  private renderStats(parent: HTMLElement, info: DecisionPathInfo): void {
    parent.createDiv({ cls: "stochastic-themes-change-title", text: "Stats" });

    if (info.chains.length === 0) {
      parent.createDiv({ cls: "stochastic-themes-empty", text: "Nothing to summarize." });
      return;
    }

    parent.createDiv({
      cls: "stochastic-themes-stats-summary",
      text:
        `${info.stepCount} step${info.stepCount === 1 ? "" : "s"} · ` +
        `mean ${formatPercent(info.meanStepMagnitudePct)} · ` +
        `total ${formatPercent(info.totalChangePct)}`,
    });

    const maxTotal = Math.max(...info.chains.map((chain) => chain.totalPct), 1e-6);
    const bars = parent.createDiv({ cls: "stochastic-themes-stat-bars" });
    for (const chain of info.chains) {
      const row = bars.createDiv({ cls: "stochastic-themes-stat-row" });
      row.createDiv({ cls: "stochastic-themes-stat-name", text: chain.targetLabel });

      const meter = row.createDiv({ cls: "stochastic-themes-stat-meter" });
      const fill = meter.createDiv({ cls: "stochastic-themes-stat-fill" });
      fill.style.width = `${Math.round((chain.totalPct / maxTotal) * 100)}%`;
      fill.toggleClass("is-lighter", chain.lightnessDeltaPct >= 0);
      fill.toggleClass("is-darker", chain.lightnessDeltaPct < 0);

      const arrow = chain.lightnessDeltaPct >= 0 ? "↑" : "↓";
      row.createDiv({
        cls: "stochastic-themes-stat-value",
        text: `${formatPercent(chain.totalPct)} ${arrow}`,
      });
    }
  }

  // --- bottom control bar -------------------------------------------------- //

  private renderControlBar(): void {
    const hasProposal = this.plugin.hasActiveProposal();
    const effectsVisible = this.plugin.areEffectsVisible();

    const bar = this.contentEl.createDiv({ cls: "stochastic-themes-controls" });
    const buttons = bar.createDiv({ cls: "stochastic-themes-control-buttons" });

    const discard = this.actionButton(buttons, "Discard", () => this.plugin.discardProposal());
    discard.disabled = !hasProposal;

    const toggle = this.actionButton(
      buttons,
      effectsVisible ? "Hide" : "Show",
      () => this.plugin.toggleEffect(),
    );

    const accept = this.actionButton(buttons, "Accept", () => void this.plugin.acceptCurrentProposal());
    accept.disabled = !hasProposal;
    accept.addClass("mod-cta");

    this.countdownEl = bar.createDiv({ cls: "stochastic-themes-countdown" });
    this.updateCountdown();
  }

  private updateCountdown(): void {
    if (!this.countdownEl) {
      return;
    }
    const ms = this.plugin.getAutoProposeCountdownMs();
    this.countdownEl.setText(
      ms === null ? "Auto changes off" : `Next change in ${formatDuration(ms)}`,
    );
  }
}

function markerText(laid: LaidOutNode): string {
  if (laid.node.id === ROOT_DECISION_ID) {
    return "★";
  }
  const match = laid.node.label.match(/^(\d+)/);
  return match ? match[1]! : "";
}

function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
