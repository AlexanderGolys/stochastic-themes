import { describe, expect, it } from "vitest";

import { TARGET_GROUPS } from "../src/targets";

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
});
