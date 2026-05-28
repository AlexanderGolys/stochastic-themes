export type RadiusKind = "hue" | "chroma" | "lightness";

export function formatRadiusValue(radius: RadiusKind, value: number): string {
  if (radius === "hue") {
    return `${formatPercent(value / 360)} (${value.toFixed(0)}deg)`;
  }

  if (radius === "chroma") {
    return formatPercent(value / 0.4);
  }

  return formatPercent(value);
}

function formatPercent(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}
