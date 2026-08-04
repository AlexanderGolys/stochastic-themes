import { sampleInverseTransform } from "smirnov";

export interface RandomSource {
  next(): number;
}

export interface NumericDomain {
  min: number;
  max: number;
}

export interface Distribution<T> {
  sample(random?: RandomSource): T | null;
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

export function weightedChoice<T>(
  entries: Array<{ value: T; weight: number }>,
  random: RandomSource = mathRandom,
): T | null {
  const total = entries.reduce((sum, entry) => {
    if (!Number.isFinite(entry.weight) || entry.weight <= 0) {
      return sum;
    }
    return sum + entry.weight;
  }, 0);

  if (total <= 0) {
    return null;
  }

  let threshold = random.next() * total;
  for (const entry of entries) {
    if (!Number.isFinite(entry.weight) || entry.weight <= 0) {
      continue;
    }

    threshold -= entry.weight;
    if (threshold <= 0) {
      return entry.value;
    }
  }

  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    if (entry && Number.isFinite(entry.weight) && entry.weight > 0) {
      return entry.value;
    }
  }

  return null;
}

export function centeredUniform(
  radius: number,
  random: RandomSource = mathRandom,
): number {
  return (random.next() * 2 - 1) * radius;
}

/**
 * A draw from the standard normal N(0, 1) via the Box-Muller transform.
 * Deterministic for a seeded {@link RandomSource}, so samplers stay testable.
 */
export function standardNormal(random: RandomSource = mathRandom): number {
  let u1 = 0;
  while (u1 <= Number.EPSILON) {
    u1 = random.next();
  }
  const u2 = random.next();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * A point drawn uniformly (by volume) from the origin-centred ball of the given
 * radius in `dimension`-dimensional Euclidean space. Direction is an isotropic
 * Gaussian, the radius follows the volume law r = R * U^(1/d).
 */
export function uniformInBall(
  radius: number,
  dimension: number,
  random: RandomSource = mathRandom,
): number[] {
  if (dimension <= 0 || radius <= 0) {
    return new Array(Math.max(0, dimension)).fill(0);
  }

  const direction = Array.from({ length: dimension }, () => standardNormal(random));
  const norm = Math.hypot(...direction) || 1;
  const r = radius * random.next() ** (1 / dimension);
  return direction.map((component) => (component / norm) * r);
}

export function boundedCenteredInterval(
  radius: number,
  feasible: NumericDomain,
): NumericDomain {
  validateDomain(feasible);
  if (!Number.isFinite(radius) || radius < 0) {
    throw new RangeError("Radius must be a finite non-negative number.");
  }

  const min = Math.max(-radius, feasible.min);
  const max = Math.min(radius, feasible.max);
  if (max <= min) {
    throw new RangeError("Bounded sample domain is empty.");
  }

  return { min, max };
}

export function centeredUniformInDomain(
  radius: number,
  feasible: NumericDomain,
  random: RandomSource = mathRandom,
): number {
  const interval = boundedCenteredInterval(radius, feasible);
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
