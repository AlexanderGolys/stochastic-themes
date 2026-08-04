import { sampleInverseTransform } from "smirnov";

export interface RandomSource {
  next(): number;
}

export interface NumericDomain {
  min: number;
  max: number;
}

export const mathRandom: RandomSource = {
  next: () => Math.random(),
};

export function uniformChoice<T>(
  values: readonly T[],
  random: RandomSource = mathRandom,
): T | null {
  if (values.length === 0) {
    return null;
  }

  const index = Math.min(
    values.length - 1,
    Math.floor(random.next() * values.length),
  );
  return values[index] ?? null;
}

export function centeredUniform(
  radius: number,
  random: RandomSource = mathRandom,
): number {
  return (random.next() * 2 - 1) * radius;
}

export function shiftedCenteredInterval(
  radius: number,
  feasible: NumericDomain,
): NumericDomain {
  validateDomain(feasible);
  if (!Number.isFinite(radius) || radius < 0) {
    throw new RangeError("Radius must be a finite non-negative number.");
  }

  const width = Math.min(radius * 2, feasible.max - feasible.min);
  const min = Math.max(feasible.min, Math.min(-radius, feasible.max - width));
  return { min, max: min + width };
}

export function centeredUniformInDomain(
  radius: number,
  feasible: NumericDomain,
  random: RandomSource = mathRandom,
): number {
  const interval = shiftedCenteredInterval(radius, feasible);
  return sampleInverseTransform({
    cdf: (x) => (x - interval.min) / (interval.max - interval.min),
    min: interval.min,
    max: interval.max,
    rng: () => random.next(),
  });
}

export function randomId(prefix = "proposal"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function validateDomain(domain: NumericDomain): void {
  if (
    !Number.isFinite(domain.min) ||
    !Number.isFinite(domain.max) ||
    domain.max <= domain.min
  ) {
    throw new RangeError("Sample domain must be a finite interval with min < max.");
  }
}
