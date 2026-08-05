import { describe, expect, it } from "vitest";

import { DEFAULT_SETTINGS, normalizeSettings } from "../src/settings";

describe("normalizeSettings", () => {
  it("enables startup proposals by default", () => {
    expect(normalizeSettings({}).proposeOnStartup).toBe(true);
  });

  it("preserves a disabled startup proposal setting", () => {
    expect(normalizeSettings({ proposeOnStartup: false }).proposeOnStartup).toBe(
      false,
    );
  });

  it("keeps the exported default in sync", () => {
    expect(DEFAULT_SETTINGS.proposeOnStartup).toBe(true);
  });

  it("migrates legacy target toggles to explicit modes", () => {
    const settings = normalizeSettings({
      targets: {
        heading1: { enabled: true },
        links: { enabled: false },
        accent: { enabled: true },
      },
    });

    expect(settings.targets.heading1.mode).toBe("visible");
    expect(settings.targets.links.mode).toBe("off");
    expect(settings.targets.accent.mode).toBe("always");
  });

  it("preserves explicit target weights independently of mode", () => {
    const settings = normalizeSettings({
      targets: { heading1: { mode: "visible", weight: 2.7 } },
    });

    expect(settings.targets.heading1).toEqual({ mode: "visible", weight: 2.7 });
  });
});
