import { describe, expect, it } from "vitest";

import {
  centeredUniformInDomain,
  shiftedCenteredInterval,
} from "../src/random";

describe("bounded mutation sampling", () => {
  it("shifts centered intervals to preserve spread near a boundary", () => {
    const interval = shiftedCenteredInterval(0.05, { min: -0.98, max: 0.02 });

    expect(interval.min).toBeCloseTo(-0.08);
    expect(interval.max).toBeCloseTo(0.02);
  });

  it("samples uniformly from the shifted feasible interval", () => {
    expect(
      centeredUniformInDomain(0.05, { min: -0.98, max: 0.02 }, { next: () => 0.75 }),
    ).toBeCloseTo(-0.005);
  });
});
