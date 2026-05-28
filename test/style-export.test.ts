import { describe, expect, it } from "vitest";

import { themeExport } from "../src/exporter";
import { renderOverlayCss } from "../src/style";

describe("style and export", () => {
  it("renders committed and temporary overlays", () => {
    const css = renderOverlayCss(
      {
        "--background-primary": "#111111",
      },
      {
        id: "proposal",
        createdAt: 1,
        expiresAt: 2,
        targetId: "accent",
        targetLabel: "Accent",
        variables: ["--interactive-accent"],
        operator: "hue",
        amount: 1,
        before: {},
        overlay: {
          "--interactive-accent": "#eeeeee",
        },
      },
    );

    expect(css).toContain("--background-primary: #111111;");
    expect(css).toContain("--interactive-accent: #eeeeee;");
  });

  it("exports a standalone theme stylesheet", () => {
    const exported = themeExport({
      themeName: "Stochastic Catppuccin",
      baseThemeName: "Catppuccin",
      overlay: {
        "--background-primary": "#111111",
      },
      exportedAt: new Date("2026-05-27T00:00:00.000Z"),
      acceptedCount: 4,
    });

    expect(exported.css).toContain("Stochastic Catppuccin");
    expect(exported.css).toContain("Base theme: Catppuccin");
    expect(exported.css).toContain("--background-primary: #111111;");
  });
});

