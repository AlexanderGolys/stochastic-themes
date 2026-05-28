import { ItemView, WorkspaceLeaf } from "obsidian";

import type StochasticThemesPlugin from "./main";

export const DECISION_GRAPH_VIEW_TYPE = "stochastic-themes-decision-graph";

export class DecisionGraphView extends ItemView {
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
  }

  render(): void {
    const nodes = this.plugin.getDecisionGraphNodes();
    const selectedId = this.plugin.getSelectedDecisionId();

    this.contentEl.empty();
    this.contentEl.addClass("stochastic-themes-graph");

    const header = this.contentEl.createDiv({
      cls: "stochastic-themes-graph-header",
    });
    header.createEl("h3", { text: "Decision graph" });
    header.createEl("p", {
      text: "Click a node to preview that accepted color state.",
    });

    const list = this.contentEl.createDiv({
      cls: "stochastic-themes-graph-list",
    });

    for (const node of nodes) {
      const row = list.createDiv({
        cls: "stochastic-themes-graph-row",
      });
      row.style.setProperty("--stochastic-themes-depth", String(node.depth));

      const button = row.createEl("button", {
        cls: "stochastic-themes-graph-node",
      });
      button.type = "button";
      button.toggleClass("is-selected", node.id === selectedId);
      button.createSpan({
        cls: "stochastic-themes-graph-node-label",
        text: node.label,
      });
      button.createSpan({
        cls: "stochastic-themes-graph-node-detail",
        text: node.detail,
      });
      button.addEventListener("click", () => {
        this.plugin.selectDecisionState(node.id);
      });
    }
  }
}
