import { MarkdownView, Notice, Plugin, normalizePath } from "obsidian";

import { normalizePluginData } from "./data";
import {
    activeDecisionSnapshot,
    activeOverlayForDecision,
    decisionPathInfo,
    decisionStateDetails,
    decisionSubtreeIds,
    decisionTreeLayout,
    deleteDecisionSubtree,
    duplicateDecision,
    latestDecisionId,
    reRootDecision,
    ROOT_DECISION_ID,
    type DecisionPathInfo,
    type DecisionStateDetails,
    type DecisionTreeLayout,
} from "./decision-graph";
import {
    DECISION_GRAPH_VIEW_TYPE,
    DecisionGraphView,
} from "./decision-graph-view";
import {
    describeDeformation,
    groupMagnitudesFromSteps,
    realizeDeformation,
    type AxisMagnitudes,
    type GroupMagnitudes,
} from "./deform";
import { visibleMutationState } from "./display";
import {
    acceptVisibleState,
    buildColorField,
    createProposal,
    samplingTargetStatuses,
    type SamplingTargetStatus,
} from "./engine";
import { snippetCss, themeExport } from "./exporter";
import { randomId } from "./random";
import { StochasticThemesSettingTab } from "./settings-tab";
import { statusText } from "./status";
import { StyleInjector } from "./style";
import { TARGET_GROUPS } from "./targets";
import type {
    OperatorKind,
    PluginData,
    Proposal,
    TargetGroup,
    TargetId,
} from "./types";

export interface DeformationEditorGroup {
    target: TargetGroup;
    magnitudes: AxisMagnitudes;
}

export default class StochasticThemesPlugin extends Plugin {
    data: PluginData = normalizePluginData(null);

    private injector = new StyleInjector();
    private proposal: Proposal | null = null;
    private proposalMagnitudes: GroupMagnitudes = new Map();
    private proposalEditorGroups = new Set<TargetId>();
    private lastMarkdownRoot: ParentNode | null = null;
    private intervalHandle: number | null = null;
    private nextAutoProposeAt: number | null = null;
    private statusBarItemEl: HTMLElement | null = null;
    private effectsVisible = true;

    async onload(): Promise<void> {
        this.data = normalizePluginData(await this.loadData());
        this.data.activeDecisionId ??= latestDecisionId(this.data.history);
        this.data.overlay = this.activeOverlay();
        this.lastMarkdownRoot =
            this.app.workspace.getActiveViewOfType(MarkdownView)?.containerEl ?? null;
        this.renderCurrentStyles();
        this.statusBarItemEl = this.addStatusBarItem();
        this.updateStatusBar();

        this.registerView(
            DECISION_GRAPH_VIEW_TYPE,
            (leaf) => new DecisionGraphView(leaf, this),
        );
        this.registerEvent(this.app.workspace.on("active-leaf-change", (leaf) => {
            if (leaf?.view instanceof MarkdownView)
                this.lastMarkdownRoot = leaf.view.containerEl;
        }));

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
                if (!this.canAcceptProposal())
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

        if (!this.data.settings.autoPropose) {
            this.nextAutoProposeAt = null;
            this.refreshDecisionGraphViews();
            return;
        }

        const interval = this.data.settings.intervalMs;
        this.nextAutoProposeAt = Date.now() + interval;
        this.intervalHandle = window.setInterval(() => {
            this.nextAutoProposeAt = Date.now() + interval;
            this.proposeNow(false);
        }, interval);
        this.registerInterval(this.intervalHandle);
    }

    proposeNow(showNotice: boolean): boolean {
        const root = this.activeRoot();
        const proposal = createProposal({
            root,
            settings: this.data.settings,
            committedOverlay: {
                ...(this.proposal?.before ?? {}),
                ...this.data.overlay,
            },
            now: Date.now(),
        });

        if (!proposal) {
            if (showNotice)
                new Notice("No eligible Stochastic Themes colors to mutate.");
            return false;
        }

        this.setProposal(proposal);
        if (showNotice)
            new Notice(`Proposed ${proposal.label}.`);
        return true;
    }

    async acceptCurrentProposal(): Promise<void> {
        if (!this.proposal || !this.canAcceptProposal()) {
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
        this.clearProposal();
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
        const droppedMagnitudes = new Map(
            [...this.proposalMagnitudes].map(([id, axes]) => [id, { ...axes }]),
        );
        const droppedGroups = new Set(this.proposalEditorGroups);
        this.clearProposal();
        if (!this.proposeNow(false)) {
            this.proposal = dropped;
            this.proposalMagnitudes = droppedMagnitudes;
            this.proposalEditorGroups = droppedGroups;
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
        this.clearProposal();
        this.effectsVisible = true;
        if (!this.proposeNow(false)) {
            this.renderCurrentStyles();
            this.updateStatusBar();
        }
        this.refreshDecisionGraphViews();
        await this.savePluginData();
        new Notice(`Undid mutation: ${selected.label}.`);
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
        this.proposalMagnitudes = groupMagnitudesFromSteps(proposal.steps);
        this.proposalEditorGroups = new Set(this.proposalMagnitudes.keys());
        this.effectsVisible = true;
        this.renderCurrentStyles();
        this.updateStatusBar();
        this.refreshDecisionGraphViews();
    }

    getDecisionTreeLayout(): DecisionTreeLayout {
        return decisionTreeLayout(this.data.history);
    }

    getDecisionPathInfo(): DecisionPathInfo {
        return decisionPathInfo(this.data.history, this.data.activeDecisionId);
    }

    getSamplingTargetStatuses(): SamplingTargetStatus[] {
        return samplingTargetStatuses(
            this.activeRoot(),
            this.data.settings,
            this.data.overlay,
        );
    }

    getDeformationEditorGroups(): DeformationEditorGroup[] {
        return [...this.proposalEditorGroups].flatMap((targetId) => {
            const target = TARGET_GROUPS.find((candidate) => candidate.id === targetId);
            return target
                ? [{ target, magnitudes: { ...(this.proposalMagnitudes.get(targetId) ?? {}) } }]
                : [];
        });
    }

    addDeformationGroup(targetId: TargetId): void {
        const available = this.getSamplingTargetStatuses().some(
            (status) => status.target.id === targetId && status.state === "active",
        );
        if (!available || this.proposalEditorGroups.has(targetId))
            return;
        this.proposalEditorGroups.add(targetId);
        this.proposalMagnitudes.set(targetId, {});
        this.rebuildEditedProposal(true);
    }

    removeDeformationGroup(targetId: TargetId): void {
        this.proposalEditorGroups.delete(targetId);
        this.proposalMagnitudes.delete(targetId);
        if (this.proposalEditorGroups.size === 0) {
            this.clearProposal();
            this.renderCurrentStyles();
            this.updateStatusBar();
            this.refreshDecisionGraphViews();
            return;
        }
        this.rebuildEditedProposal(true);
    }

    setDeformationMagnitude(
        targetId: TargetId,
        axis: OperatorKind,
        magnitude: number,
    ): void {
        if (!this.proposalEditorGroups.has(targetId) || !Number.isFinite(magnitude))
            return;
        const limit = this.getDeformationSliderLimit();
        const axes = this.proposalMagnitudes.get(targetId) ?? {};
        axes[axis] = Math.max(-limit, Math.min(limit, magnitude));
        this.proposalMagnitudes.set(targetId, axes);
        this.rebuildEditedProposal(false);
    }

    async setTargetWeight(targetId: TargetId, weight: number): Promise<void> {
        if (!Number.isFinite(weight) || weight <= 0)
            return;
        this.data.settings.targets[targetId].weight = weight;
        await this.savePluginData();
    }

    getDeformationSliderLimit(): number {
        return this.data.settings.sampler.rgbStep * 2;
    }

    canAcceptProposal(): boolean {
        return (this.proposal?.variables.length ?? 0) > 0;
    }

    hasActiveProposal(): boolean {
        return this.proposal !== null;
    }

    areEffectsVisible(): boolean {
        return this.effectsVisible;
    }

    /** Milliseconds until the next automatic proposal, or null when auto is off. */
    getAutoProposeCountdownMs(): number | null {
        if (!this.data.settings.autoPropose || this.nextAutoProposeAt === null) {
            return null;
        }
        return Math.max(0, this.nextAutoProposeAt - Date.now());
    }

    discardProposal(): void {
        this.dropProposal(true);
    }

    toggleEffect(): void {
        this.toggleCurrentEffect();
    }

    getSelectedDecisionId(): string {
        return this.data.activeDecisionId ?? ROOT_DECISION_ID;
    }

    getDecisionStateDetails(): DecisionStateDetails {
        return decisionStateDetails(
            this.data.history,
            this.data.activeDecisionId,
            this.data.overlay,
        );
    }

    /** Quietly restore a node's accepted state as the active checkpoint. */
    async selectDecisionState(decisionId: string): Promise<void> {
        this.restoreDecisionState(decisionId);
        this.refreshDecisionGraphViews();
        await this.savePluginData();
        new Notice("Restored decision state.");
    }

    /** Restore a checkpoint and immediately sample a fresh branch from it. */
    async resampleFromDecision(decisionId: string): Promise<void> {
        this.restoreDecisionState(decisionId);
        this.proposeNow(true);
        this.refreshDecisionGraphViews();
        await this.savePluginData();
    }

    private restoreDecisionState(decisionId: string): void {
        this.data.activeDecisionId =
            decisionId === ROOT_DECISION_ID ? null : decisionId;
        this.data.overlay = this.activeOverlay();
        this.clearProposal();
        this.effectsVisible = true;
        this.renderCurrentStyles();
        this.updateStatusBar();
    }

    async deleteDecisionNode(decisionId: string): Promise<void> {
        if (decisionId === ROOT_DECISION_ID) {
            new Notice("The original state cannot be deleted.");
            return;
        }

        const removed = decisionSubtreeIds(this.data.history, decisionId);
        const target = activeDecisionSnapshot(this.data.history, decisionId);
        this.data.history = deleteDecisionSubtree(this.data.history, decisionId);

        if (this.data.activeDecisionId && removed.has(this.data.activeDecisionId)) {
            this.data.activeDecisionId = target?.parentId ?? null;
        }

        await this.applyHistoryChange("Deleted decision branch.");
    }

    async duplicateDecisionNode(decisionId: string): Promise<void> {
        const { history, newId } = duplicateDecision(
            this.data.history,
            decisionId,
            () => randomId("accepted"),
        );
        if (!newId) {
            new Notice("The original state cannot be duplicated.");
            return;
        }

        this.data.history = history;
        this.data.activeDecisionId = newId;
        await this.applyHistoryChange("Duplicated decision node.");
    }

    async makeRootDecisionNode(decisionId: string): Promise<void> {
        if (decisionId === ROOT_DECISION_ID) {
            return;
        }

        const keep = decisionSubtreeIds(this.data.history, decisionId);
        this.data.history = reRootDecision(this.data.history, decisionId);
        if (this.data.activeDecisionId && !keep.has(this.data.activeDecisionId)) {
            this.data.activeDecisionId = decisionId;
        }

        await this.applyHistoryChange("Re-rooted the decision tree.");
    }

    async hardReset(): Promise<void> {
        this.data.history = [];
        this.data.overlay = {};
        this.data.activeDecisionId = null;
        this.clearProposal();
        this.effectsVisible = true;
        this.injector.remove();
        await this.removeSnippetFile();
        this.renderCurrentStyles();
        this.updateStatusBar();
        this.refreshDecisionGraphViews();
        await this.savePluginData();
        new Notice("Hard reset: cleared all corrections.");
    }

    async saveSnippet(): Promise<void> {
        if (Object.keys(this.data.overlay).length === 0) {
            new Notice("No accepted color corrections to save.");
            return;
        }

        const folder = normalizePath(`${this.app.vault.configDir}/snippets`);
        await this.ensureFolder(folder);
        await this.app.vault.adapter.write(
            this.snippetPath(),
            snippetCss(this.data.overlay, new Date()),
        );
        new Notice("Saved color correction snippet. Enable it in Appearance settings.");
    }

    async exportColorScheme(): Promise<void> {
        await this.exportAdaptedTheme();
    }

    /** Recompute the overlay for the active node and persist a history edit. */
    private async applyHistoryChange(notice: string): Promise<void> {
        this.data.activeDecisionId ??= latestDecisionId(this.data.history);
        this.data.overlay = this.activeOverlay();
        this.clearProposal();
        this.effectsVisible = true;
        this.renderCurrentStyles();
        this.updateStatusBar();
        this.refreshDecisionGraphViews();
        await this.savePluginData();
        new Notice(notice);
    }

    private snippetPath(): string {
        return normalizePath(
            `${this.app.vault.configDir}/snippets/stochastic-themes.css`,
        );
    }

    private async removeSnippetFile(): Promise<void> {
        const path = this.snippetPath();
        if (await this.app.vault.adapter.exists(path)) {
            await this.app.vault.adapter.remove(path);
        }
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
        this.refreshDecisionGraphViews();
        new Notice(
            this.effectsVisible
                ? "Showing Stochastic Themes effect."
                : "Hiding Stochastic Themes effect.",
        );
    }

    private activeRoot(): ParentNode {
        const active = this.app.workspace.getActiveViewOfType(MarkdownView)?.containerEl;
        if (active) {
            this.lastMarkdownRoot = active;
            return active;
        }
        return this.lastMarkdownRoot ?? document.body;
    }

    private rebuildEditedProposal(refreshView: boolean): void {
        const now = Date.now();
        const realized = realizeDeformation(
            buildColorField(this.activeRoot(), this.data.settings, {
                ...(this.proposal?.before ?? {}),
                ...this.data.overlay,
            }),
            this.proposalMagnitudes,
        );
        const previous = this.proposal;
        this.proposal = {
            id: previous?.id ?? randomId("proposal"),
            createdAt: previous?.createdAt ?? now,
            expiresAt: now + this.data.settings.timeoutMs,
            samplerId: previous?.samplerId ?? this.data.settings.sampler.active,
            label: describeDeformation(realized.steps),
            steps: realized.steps,
            variables: realized.variables,
            before: realized.before,
            overlay: realized.overlay,
        };
        this.effectsVisible = true;
        this.renderCurrentStyles();
        this.updateStatusBar();
        if (refreshView)
            this.refreshDecisionGraphViews();
    }

    private clearProposal(): void {
        this.proposal = null;
        this.proposalMagnitudes.clear();
        this.proposalEditorGroups.clear();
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
