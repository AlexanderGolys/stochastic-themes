import { describe, expect, it, vi } from "vitest";

import { TARGET_GROUPS, targetIsVisible } from "../src/targets";

describe("target groups", () => {
  it("does not target normal body text", () => {
    expect(TARGET_GROUPS.map((target) => target.id)).not.toContain("text");
  });

  it("splits headings by level", () => {
    expect(TARGET_GROUPS.map((target) => target.id)).toEqual(
      expect.arrayContaining([
        "heading1",
        "heading2",
        "heading3",
        "heading4",
        "heading5",
        "heading6",
      ]),
    );
    expect(TARGET_GROUPS.map((target) => target.id)).not.toContain("headings");
  });

  it("uses visibility as a binary clipped-screen gate", () => {
    const root = document.createElement("div");
    const heading = document.createElement("h1");
    root.appendChild(heading);
    root.classList.add("markdown-preview-view");
    document.body.appendChild(root);
    vi.spyOn(root, "getBoundingClientRect").mockReturnValue(rect(0, 0, 100, 100));
    const headingRect = vi.spyOn(heading, "getBoundingClientRect");
    const target = TARGET_GROUPS.find((candidate) => candidate.id === "heading1")!;

    headingRect.mockReturnValue(rect(99, 99, 101, 101));
    expect(targetIsVisible(root, target)).toBe(false);
    headingRect.mockReturnValue(rect(98, 98, 100, 100));
    expect(targetIsVisible(root, target)).toBe(true);

    root.remove();
  });
});

function rect(left: number, top: number, right: number, bottom: number): DOMRect {
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect;
}
