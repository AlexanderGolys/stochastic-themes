import { MarkdownView, Notice, Plugin, normalizePath } from "obsidian";

import { normalizePluginData } from "./data";
import {
    activeDecisionSnapshot,
    activeOverlayForDecision,
    decisionGraphNodes,
    decisionSubtreeIds,
    latestDecisionId,
    type DecisionGraphNode,
} from "./decision-graph";
import {
    DECISION_GRAPH_VIEW_TYPE,
    DecisionGraphView,
} from "./decision-graph-view";
import { visibleMutationState } from "./display";
import { acceptVisibleState, createProposal } from "./engine";
import { themeExport } from "./exporter";
import { uniformChoice } from "./random";
import { StochasticThemesSettingTab } from "./settings-tab";
import { statusText } from "./status";
import { StyleInjector } from "./style";
import { eligibleTargets } from "./targets";
import type { PluginData, Proposal } from "./types";

export default class StochasticThemesPlugin extends Plugin {
    data: PluginData = normalizePluginData(null);

    private injector = new StyleInjector();
    private proposal: Proposal | null = null;
    private intervalHandle: number | null = null;
    private statusBarItemEl: HTMLElement | null = null;
    private effectsVisible = true;

    async onload(): Promise<void> {
        this.data = normalizePluginData(await this.loadData());
        this.data.activeDecisionId ??= latestDecisionId(this.data.history);
        this.data.overlay = this.activeOverlay();
        this.renderCurrentStyles();
        this.statusBarItemEl = this.addStatusBarItem();
        this.updateStatusBar();

        this.registerView(
            DECISION_GRAPH_VIEW_TYPE,
            (leaf) => new DecisionGraphView(leaf, this),
        );

        this.addCommand({
            id: "propose-now",
            name: "Propose color mutation now",
            callback: () => {
                this.proposeNow(true);
            },
        });

        this.addCommand({
            id: "accept-proposal",
            name: "Accept current color state and continue",
            checkCallback: (checking) => {
                if (!this.proposal)
                    return false;
                if (!checking)
                    void this.acceptCurrentProposal();
                return true;
            },
        });

        this.addCommand({
            id: "drop-proposal",
            name: "Drop color proposal and redraw",
            callback: () => {
                this.dropProposal(true);
            },
        });

        this.addCommand({
            id: "toggle-current-effect",
            name: "Toggle current Stochastic Themes effect",
            callback: () => {
                this.toggleCurrentEffect();
            },
        });

        this.addCommand({
            id: "open-decision-graph",
            name: "Open decision graph",
            callback: () => {
                void this.openDecisionGraph();
            },
        });

        this.addCommand({
            id: "undo-last-accepted",
            name: "Undo last accepted color mutation",
            callback: () => {
                void this.undoLastAccepted();
            },
        });

        this.addCommand({
            id: "export-adapted-theme",
            name: "Export adapted theme",
            callback: () => {
                void this.exportAdaptedTheme();
            },
        });

        this.addSettingTab(new StochasticThemesSettingTab(this));
        this.app.workspace.onLayoutReady(() => {
            if (this.data.settings.proposeOnStartup)
                this.proposeNow(false);
        });
        this.reschedule();
    }

    onunload(): void {
        this.clearTimers();
        this.injector.remove();
    }

    async savePluginData(): Promise<void> {
        await this.saveData(this.data);
    }

    reschedule(): void {
        if (this.intervalHandle !== null) {
            window.clearInterval(this.intervalHandle);
            this.intervalHandle = null;
        }

        if (!this.data.settings.autoPropose)
            return;

        this.intervalHandle = window.setInterval(() => {
            this.proposeNow(false);
        }, this.data.settings.intervalMs);
        this.registerInterval(this.intervalHandle);
    }

    proposeNow(showNotice: boolean): boolean {
        const root = this.activeRoot();
        const targets = eligibleTargets(root, this.data.settings);
        const target = uniformChoice(targets);
        if (!target) {
            if (showNotice)
                new Notice("No eligible Stochastic Themes targets are visible.");
            return false;
        }

        const proposal = createProposal({
            root,
            target,
            settings: this.data.settings,
            committedOverlay: this.data.overlay,
            now: Date.now(),
        });

        if (!proposal) {
            if (showNotice)
                new Notice(`Could not mutate ${target.label}.`);
            return false;
        }

        this.setProposal(proposal);
        if (showNotice)
            new Notice(`Proposed ${proposal.targetLabel} ${proposal.operator}.`);
        return true;
    }

    async acceptCurrentProposal(): Promise<void> {
        if (!this.proposal) {
            new Notice("No active Stochastic Themes proposal.");
            return;
        }

        const acceptedVisibleProposal = this.effectsVisible;
        const result = acceptVisibleState({
            committedOverlay: this.data.overlay,
            history: this.data.history,
            proposal: this.proposal,
            effectsVisible: this.effectsVisible,
            parentId: this.data.activeDecisionId,
            historyLimit: this.data.settings.historyLimit,
            acceptedAt: Date.now(),
        });

        this.data.overlay = result.overlay;
        this.data.history = result.history;
        this.data.activeDecisionId = result.accepted.id;
        this.proposal = null;
        this.effectsVisible = true;
        if (!this.proposeNow(false)) {
            this.renderCurrentStyles();
            this.updateStatusBar();
        }
        this.refreshDecisionGraphViews();
        await this.savePluginData();
        new Notice(
            acceptedVisibleProposal
                ? "Accepted visible color mutation."
                : "Kept current color state.",
        );
    }

    dropProposal(showNotice: boolean): void {
        if (!this.proposal) {
            this.proposeNow(showNotice);
            return;
        }

        const dropped = this.proposal;
        this.proposal = null;
        if (!this.proposeNow(false)) {
            this.proposal = dropped;
            this.renderCurrentStyles();
            this.updateStatusBar();
            return;
        }
        if (showNotice)
            new Notice("Dropped color proposal and redrew.");
    }

    async undoLastAccepted(): Promise<void> {
        const selected = activeDecisionSnapshot(
            this.data.history,
            this.data.activeDecisionId,
        );

        if (!selected) {
            new Notice("No accepted color mutation to undo.");
            return;
        }

        const removedIds = decisionSubtreeIds(this.data.history, selected.id);
        this.data.history = this.data.history.filter(
            (snapshot) => !removedIds.has(snapshot.id),
        );
        this.data.activeDecisionId = selected.parentId;
        this.data.overlay = this.activeOverlay();
        this.proposal = null;
        this.effectsVisible = true;
        if (!this.proposeNow(false)) {
            this.renderCurrentStyles();
            this.updateStatusBar();
        }
        this.refreshDecisionGraphViews();
        await this.savePluginData();
        new Notice(`Undid ${selected.targetLabel} mutation.`);
    }

    async exportAdaptedTheme(): Promise<void> {
        if (Object.keys(this.data.overlay).length === 0) {
            new Notice("No accepted color mutations to export.");
            return;
        }

        const baseThemeName = this.currentThemeName();
        const themeName = `Stochastic ${baseThemeName}`;
        const exported = themeExport({
            themeName,
            baseThemeName,
            overlay: this.data.overlay,
            exportedAt: new Date(),
            acceptedCount: this.data.history.length,
        });
        const folder = normalizePath(
            `${this.app.vault.configDir}/themes/${slugify(themeName)}`,
        );

        await this.ensureFolder(folder);
        await this.app.vault.adapter.write(
            normalizePath(`${folder}/theme.css`),
            exported.css,
        );

        new Notice(`Exported ${exported.themeName}.`);
    }

    private setProposal(proposal: Proposal): void {
        this.proposal = proposal;
        this.effectsVisible = true;
        this.renderCurrentStyles();
        this.updateStatusBar();
    }

    getDecisionGraphNodes(): DecisionGraphNode[] {
        return decisionGraphNodes(this.data.history);
    }

    getSelectedDecisionId(): string | null {
        return this.data.activeDecisionId;
    }

    async selectDecisionState(decisionId: string): Promise<void> {
        const overlay = activeOverlayForDecision(this.data.history, decisionId, this.data.overlay);
        this.data.activeDecisionId = decisionId === "root" ? null : decisionId;
        this.data.overlay = overlay;
        this.proposal = null;
        this.effectsVisible = true;
        this.renderCurrentStyles();
        this.updateStatusBar();
        this.refreshDecisionGraphViews();
        await this.savePluginData();
        new Notice("Selected Stochastic Themes decision state.");
    }

    async openDecisionGraph(): Promise<void> {
        await this.app.workspace.ensureSideLeaf(DECISION_GRAPH_VIEW_TYPE, "right", {
            active: true,
            reveal: true,
        });
        this.refreshDecisionGraphViews();
    }

    private toggleCurrentEffect(): void {
        if (!this.proposal && Object.keys(this.data.overlay).length === 0) {
            new Notice("No Stochastic Themes effect to toggle.");
            return;
        }

        this.effectsVisible = !this.effectsVisible;
        this.renderCurrentStyles();
        this.updateStatusBar();
        new Notice(
            this.effectsVisible
                ? "Showing Stochastic Themes effect."
                : "Hiding Stochastic Themes effect.",
        );
    }

    private activeRoot(): ParentNode {
        return this.app.workspace.getActiveViewOfType(MarkdownView)?.containerEl ?? document.body;
    }

    private currentThemeName(): string {
        const stored = localStorage.getItem("theme");
        return stored && stored.length > 0 ? stored : "Theme";
    }

    private async ensureFolder(path: string): Promise<void> {
        const adapter = this.app.vault.adapter;
        if (await adapter.exists(path))
            return;
        await adapter.mkdir(path);
    }

    private clearTimers(): void {
        if (this.intervalHandle !== null) {
            window.clearInterval(this.intervalHandle);
            this.intervalHandle = null;
        }
    }

    private renderCurrentStyles(): void {
        const latestAccepted = activeDecisionSnapshot(
            this.data.history,
            this.data.activeDecisionId,
        );
        const visible = visibleMutationState({
            overlay: this.data.overlay,
            proposal: this.proposal,
            activeAccepted: latestAccepted,
            effectsVisible: this.effectsVisible,
        });

        this.injector.render(visible.overlay, visible.proposal);
    }

    private updateStatusBar(): void {
        this.statusBarItemEl?.setText(
            statusText({
                proposal: this.proposal,
                latestAccepted: activeDecisionSnapshot(
                    this.data.history,
                    this.data.activeDecisionId,
                ),
                effectsVisible: this.effectsVisible,
            }),
        );
    }

    private activeOverlay(): Record<string, string> {
        return activeOverlayForDecision(this.data.history, this.data.activeDecisionId, this.data.overlay);
    }

    private refreshDecisionGraphViews(): void {
        for (const leaf of this.app.workspace.getLeavesOfType(DECISION_GRAPH_VIEW_TYPE))
            if (leaf.view instanceof DecisionGraphView)
                leaf.view.render();
    }
}

function slugify(value: string): string {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}
