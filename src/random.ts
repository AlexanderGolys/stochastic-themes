export interface RandomSource {
  next(): number;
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

export function randomId(prefix = "proposal"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

