import { canParseColor, normalizeCssColor } from "./color";
import { findRepresentativeElement } from "./targets";
import type { Overlay, ResolvedVariable, TargetGroup } from "./types";

export function resolveTargetVariables(
  root: ParentNode,
  target: TargetGroup,
  committedOverlay: Overlay,
): ResolvedVariable[] {
  const representative = findRepresentativeElement(root, target);
  const fallback = representative
    ? readComputedProperty(representative, target.fallbackProperty)
    : null;

  return target.variables.map((variable) => {
    const committed = committedOverlay[variable];
    if (canParseColor(committed)) {
      return { variable, value: committed };
    }

    const cssVariable = readCssVariable(variable);
    if (canParseColor(cssVariable)) {
      return { variable, value: normalizeCssColor(cssVariable) };
    }

    return { variable, value: fallback };
  });
}

function readCssVariable(variable: string): string | null {
  const value = window
    .getComputedStyle(document.body)
    .getPropertyValue(variable)
    .trim();
  return normalizeCssColor(value);
}

function readComputedProperty(
  element: HTMLElement,
  property: "color" | "backgroundColor" | "borderColor",
): string | null {
  const style = window.getComputedStyle(element);
  const value = style[property].trim();
  return canParseColor(value) ? normalizeCssColor(value) : null;
}

