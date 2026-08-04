import { describe, expect, it } from "vitest";

import {
  boundedCenteredInterval,
  centeredUniformInDomain,
  weightedChoice,
} from "../src/random";

describe("bounded mutation sampling", () => {
  it("intersects centered intervals with feasible domains near a boundary", () => {
    const interval = boundedCenteredInterval(0.05, { min: -0.39, max: 0.01 });

    expect(interval.min).toBeCloseTo(-0.05);
    expect(interval.max).toBeCloseTo(0.01);
  });

  it("samples uniformly from the bounded feasible interval", () => {
    expect(
      centeredUniformInDomain(0.05, { min: -0.39, max: 0.01 }, { next: () => 0.75 }),
    ).toBeCloseTo(-0.005);
  });

  it("ignores zero-weight choices", () => {
    expect(
      weightedChoice(
        [
          { value: "lightness", weight: 0.5 },
          { value: "chroma", weight: 0.5 },
          { value: "hue", weight: 0 },
        ],
        { next: () => 0.99 },
      ),
    ).toBe("chroma");
  });
});
