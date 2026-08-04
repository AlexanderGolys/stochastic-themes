export type RadiusKind = "hue" | "chroma" | "lightness";

export function formatRadiusValue(radius: RadiusKind, value: number): string {
  if (radius === "hue") {
    return formatPercent(value / 360);
  }

  if (radius === "chroma") {
    return formatPercent(value / 0.4);
  }

  return formatPercent(value);
}

export function formatSignedRadiusValue(
  radius: RadiusKind,
  value: number,
): string {
  const sign = value >= 0 ? "+" : "-";
  return `${sign}${formatRadiusValue(radius, Math.abs(value))}`;
}

function formatPercent(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}
