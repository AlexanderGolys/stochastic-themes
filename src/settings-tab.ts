import { PluginSettingTab, Setting } from "obsidian";

import { formatRadiusValue } from "./settings-format";
import { TARGET_GROUPS } from "./targets";
import type StochasticThemesPlugin from "./main";

export class StochasticThemesSettingTab extends PluginSettingTab {
  constructor(private readonly plugin: StochasticThemesPlugin) {
    super(plugin.app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl).setName("Stochastic Themes").setHeading();

    new Setting(containerEl)
      .setName("Propose on startup")
      .setDesc("Show an initial color mutation when the plugin loads.")
      .addToggle((toggle) => {
        toggle
          .setValue(this.plugin.data.settings.proposeOnStartup)
          .onChange(async (value) => {
            this.plugin.data.settings.proposeOnStartup = value;
            await this.plugin.savePluginData();
          });
      });

    new Setting(containerEl)
      .setName("Automatic proposals")
      .setDesc("Offer a new color mutation on the configured interval.")
      .addToggle((toggle) => {
        toggle
          .setValue(this.plugin.data.settings.autoPropose)
          .onChange(async (value) => {
            this.plugin.data.settings.autoPropose = value;
            await this.plugin.savePluginData();
            this.plugin.reschedule();
          });
      });

    new Setting(containerEl)
      .setName("Proposal interval")
      .setDesc("Seconds between automatic proposals.")
      .addText((text) => {
        text
          .setPlaceholder("300")
          .setValue(String(Math.round(this.plugin.data.settings.intervalMs / 1000)))
          .onChange(async (value) => {
            const seconds = positiveNumber(value);
            if (!seconds) {
              return;
            }
            this.plugin.data.settings.intervalMs = seconds * 1000;
            await this.plugin.savePluginData();
            this.plugin.reschedule();
          });
      });

    new Setting(containerEl)
      .setName("History limit")
      .setDesc("Accepted snapshots to keep for undo/export context.")
      .addText((text) => {
        text
          .setPlaceholder("100")
          .setValue(String(this.plugin.data.settings.historyLimit))
          .onChange(async (value) => {
            const limit = positiveNumber(value);
            if (!limit) {
              return;
            }
            this.plugin.data.settings.historyLimit = Math.max(1, Math.floor(limit));
            this.plugin.data.history = this.plugin.data.history.slice(
              -this.plugin.data.settings.historyLimit,
            );
            await this.plugin.savePluginData();
          });
      });

    new Setting(containerEl).setName("Mutation radii").setHeading();

    new Setting(containerEl)
      .setName("Hue radius")
      .setDesc("Maximum OKLCH hue shift as a share of the hue wheel.")
      .addSlider((slider) => {
        const valueEl = slider.sliderEl.parentElement?.createSpan({
          cls: "stochastic-themes-slider-value",
          text: formatRadiusValue("hue", slider.getValue()),
        });
        slider
          .setLimits(1, 45, 1)
          .setValue(this.plugin.data.settings.operatorRadii.hueDegrees)
          .setDynamicTooltip()
          .onChange(async (value) => {
            valueEl?.setText(formatRadiusValue("hue", value));
            this.plugin.data.settings.operatorRadii.hueDegrees = value;
            await this.plugin.savePluginData();
          });
        valueEl?.setText(formatRadiusValue("hue", slider.getValue()));
      });

    new Setting(containerEl)
      .setName("Chroma radius")
      .setDesc("Maximum OKLCH chroma shift as a share of the 0-0.4 chroma range.")
      .addSlider((slider) => {
        const valueEl = slider.sliderEl.parentElement?.createSpan({
          cls: "stochastic-themes-slider-value",
          text: formatRadiusValue("chroma", slider.getValue()),
        });
        slider
          .setLimits(0.001, 0.08, 0.001)
          .setValue(this.plugin.data.settings.operatorRadii.chroma)
          .setDynamicTooltip()
          .onChange(async (value) => {
            valueEl?.setText(formatRadiusValue("chroma", value));
            this.plugin.data.settings.operatorRadii.chroma = value;
            await this.plugin.savePluginData();
          });
        valueEl?.setText(formatRadiusValue("chroma", slider.getValue()));
      });

    new Setting(containerEl)
      .setName("Lightness radius")
      .setDesc("Maximum OKLCH lightness shift as a share of the 0-100% lightness range.")
      .addSlider((slider) => {
        const valueEl = slider.sliderEl.parentElement?.createSpan({
          cls: "stochastic-themes-slider-value",
          text: formatRadiusValue("lightness", slider.getValue()),
        });
        slider
          .setLimits(0.001, 0.08, 0.001)
          .setValue(this.plugin.data.settings.operatorRadii.lightness)
          .setDynamicTooltip()
          .onChange(async (value) => {
            valueEl?.setText(formatRadiusValue("lightness", value));
            this.plugin.data.settings.operatorRadii.lightness = value;
            await this.plugin.savePluginData();
          });
        valueEl?.setText(formatRadiusValue("lightness", slider.getValue()));
      });

    new Setting(containerEl).setName("Targets").setHeading();

    for (const target of TARGET_GROUPS) {
      new Setting(containerEl)
        .setName(target.label)
        .setDesc(target.structural ? "Always eligible." : "Eligible only when visible.")
        .addToggle((toggle) => {
          toggle
            .setValue(this.plugin.data.settings.targets[target.id]?.enabled ?? true)
            .onChange(async (value) => {
              this.plugin.data.settings.targets[target.id] = { enabled: value };
              await this.plugin.savePluginData();
            });
        });
    }
  }
}

function positiveNumber(value: string): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}
