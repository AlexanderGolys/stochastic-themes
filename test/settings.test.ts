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
});
