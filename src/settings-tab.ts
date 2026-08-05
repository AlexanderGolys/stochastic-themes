import { PluginSettingTab, Setting } from "obsidian";

import { SAMPLER_OPTIONS } from "./deform";
import { TARGET_GROUPS } from "./targets";
import type StochasticThemesPlugin from "./main";
import type { SamplerId, TargetMode } from "./types";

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

    new Setting(containerEl).setName("Distribution").setHeading();

    const activeSampler = SAMPLER_OPTIONS.find(
      (sampler) => sampler.id === this.plugin.data.settings.sampler.active,
    );

    new Setting(containerEl)
      .setName("Sampler")
      .setDesc(activeSampler?.description ?? "Distribution proposing deformations.")
      .addDropdown((dropdown) => {
        for (const sampler of SAMPLER_OPTIONS) {
          dropdown.addOption(sampler.id, sampler.label);
        }
        dropdown
          .setValue(this.plugin.data.settings.sampler.active)
          .onChange(async (value) => {
            this.plugin.data.settings.sampler.active = value as SamplerId;
            await this.plugin.savePluginData();
            this.display();
          });
      });

    new Setting(containerEl)
      .setName("sRGB step")
      .setDesc("Typical on-screen jump, measured as sRGB L2 distance (0-1 per channel).")
      .addSlider((slider) => {
        const valueEl = slider.sliderEl.parentElement?.createSpan({
          cls: "stochastic-themes-slider-value",
          text: formatStep(slider.getValue()),
        });
        slider
          .setLimits(0.01, 0.4, 0.01)
          .setValue(this.plugin.data.settings.sampler.rgbStep)
          .setDynamicTooltip()
          .onChange(async (value) => {
            valueEl?.setText(formatStep(value));
            this.plugin.data.settings.sampler.rgbStep = value;
            await this.plugin.savePluginData();
          });
        valueEl?.setText(formatStep(slider.getValue()));
      });

    new Setting(containerEl)
      .setName("Joint variance scale")
      .setDesc("Spread of the weighted joint Gaussian (ignored by the other samplers).")
      .addSlider((slider) => {
        const valueEl = slider.sliderEl.parentElement?.createSpan({
          cls: "stochastic-themes-slider-value",
          text: slider.getValue().toFixed(2),
        });
        slider
          .setLimits(0.25, 6, 0.25)
          .setValue(this.plugin.data.settings.sampler.jointScale)
          .setDynamicTooltip()
          .onChange(async (value) => {
            valueEl?.setText(value.toFixed(2));
            this.plugin.data.settings.sampler.jointScale = value;
            await this.plugin.savePluginData();
          });
        valueEl?.setText(slider.getValue().toFixed(2));
      });

    new Setting(containerEl).setName("Targets").setHeading();

    for (const target of TARGET_GROUPS) {
      new Setting(containerEl)
        .setName(target.label)
        .setDesc("Choose whether this group is always sampled, visibility-gated, or off.")
        .addDropdown((dropdown) => {
          dropdown
            .addOption("always", "Always")
            .addOption("visible", "When visible")
            .addOption("off", "Off")
            .setValue(this.plugin.data.settings.targets[target.id].mode)
            .onChange(async (value) => {
              this.plugin.data.settings.targets[target.id].mode = value as TargetMode;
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

function formatStep(value: number): string {
  return `${(value * 100).toFixed(0)}%`;
}
