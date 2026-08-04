import type { PluginSettings, TargetGroup, TargetId } from "./types";

// Rough prominence baselines for groups that paint broad surfaces and have no
// selectors to measure. Everything else is measured by visible on-screen area,
// so these are only a floor. Tune freely — prominence is just the weight that
// the joint sampler conditions on.
const STRUCTURAL_PROMINENCE: Partial<Record<TargetId, number>> = {
  background: 1,
  backgroundAlt: 0.5,
  accent: 0.12,
  selection: 0.06,
  border: 0.08,
};

export const TARGET_GROUPS: TargetGroup[] = [
  {
    id: "background",
    label: "Background",
    variables: ["--background-primary", "--background-secondary"],
    structural: true,
    fallbackProperty: "backgroundColor",
    operators: ["hue", "chroma", "lightness"],
  },
  {
    id: "backgroundAlt",
    label: "Background alt",
    variables: ["--background-primary-alt", "--background-secondary-alt"],
    structural: true,
    fallbackProperty: "backgroundColor",
    operators: ["hue", "chroma", "lightness"],
  },
  {
    id: "accent",
    label: "Accent",
    variables: [
      "--interactive-accent",
      "--interactive-accent-hover",
      "--text-accent",
      "--text-accent-hover",
    ],
    structural: true,
    fallbackProperty: "color",
    operators: ["hue", "chroma", "lightness"],
  },
  {
    id: "selection",
    label: "Selection",
    variables: ["--text-selection", "--text-selection-opaque"],
    structural: true,
    fallbackProperty: "backgroundColor",
    operators: ["hue", "chroma", "lightness"],
  },
  {
    id: "border",
    label: "Border",
    variables: ["--background-modifier-border", "--divider-color"],
    structural: true,
    fallbackProperty: "borderColor",
    operators: ["hue", "chroma", "lightness"],
  },
  {
    id: "heading1",
    label: "Heading 1",
    variables: ["--h1-color"],
    structural: false,
    selectors: [".markdown-preview-view h1", ".cm-header-1"],
    fallbackProperty: "color",
    operators: ["hue", "chroma", "lightness"],
  },
  {
    id: "heading2",
    label: "Heading 2",
    variables: ["--h2-color"],
    structural: false,
    selectors: [".markdown-preview-view h2", ".cm-header-2"],
    fallbackProperty: "color",
    operators: ["hue", "chroma", "lightness"],
  },
  {
    id: "heading3",
    label: "Heading 3",
    variables: ["--h3-color"],
    structural: false,
    selectors: [".markdown-preview-view h3", ".cm-header-3"],
    fallbackProperty: "color",
    operators: ["hue", "chroma", "lightness"],
  },
  {
    id: "heading4",
    label: "Heading 4",
    variables: ["--h4-color"],
    structural: false,
    selectors: [".markdown-preview-view h4", ".cm-header-4"],
    fallbackProperty: "color",
    operators: ["hue", "chroma", "lightness"],
  },
  {
    id: "heading5",
    label: "Heading 5",
    variables: ["--h5-color"],
    structural: false,
    selectors: [".markdown-preview-view h5", ".cm-header-5"],
    fallbackProperty: "color",
    operators: ["hue", "chroma", "lightness"],
  },
  {
    id: "heading6",
    label: "Heading 6",
    variables: ["--h6-color"],
    structural: false,
    selectors: [".markdown-preview-view h6", ".cm-header-6"],
    fallbackProperty: "color",
    operators: ["hue", "chroma", "lightness"],
  },
  {
    id: "emphasis",
    label: "Bold and italic",
    variables: ["--bold-color", "--italic-color"],
    structural: false,
    selectors: [
      ".markdown-preview-view strong",
      ".markdown-preview-view em",
      ".cm-strong",
      ".cm-em",
    ],
    fallbackProperty: "color",
    operators: ["hue", "chroma", "lightness"],
  },
  {
    id: "links",
    label: "Links",
    variables: ["--link-color", "--link-color-hover", "--link-external-color"],
    structural: false,
    selectors: [
      ".markdown-preview-view a",
      ".internal-link",
      ".external-link",
      ".cm-link",
      ".cm-hmd-internal-link",
    ],
    fallbackProperty: "color",
    operators: ["hue", "chroma", "lightness"],
  },
  {
    id: "code",
    label: "Code",
    variables: [
      "--code-normal",
      "--code-comment",
      "--code-keyword",
      "--code-string",
      "--code-function",
    ],
    structural: false,
    selectors: [
      ".markdown-preview-view code",
      ".markdown-preview-view pre",
      ".cm-inline-code",
      ".HyperMD-codeblock",
    ],
    fallbackProperty: "color",
    operators: ["hue", "chroma", "lightness"],
  },
  {
    id: "blockquote",
    label: "Blockquotes",
    variables: ["--blockquote-border-color", "--blockquote-color"],
    structural: false,
    selectors: [".markdown-preview-view blockquote", ".HyperMD-quote"],
    fallbackProperty: "color",
    operators: ["hue", "chroma", "lightness"],
  },
  {
    id: "tags",
    label: "Tags",
    variables: [
      "--tag-color",
      "--tag-background",
      "--tag-color-hover",
      "--tag-background-hover",
    ],
    structural: false,
    selectors: [".tag", ".cm-hashtag", ".metadata-property-value .multi-select-pill"],
    fallbackProperty: "color",
    operators: ["hue", "chroma", "lightness"],
  },
  {
    id: "checkboxes",
    label: "Checkboxes",
    variables: [
      "--checkbox-color",
      "--checkbox-color-hover",
      "--checkbox-border-color",
      "--checklist-done-color",
    ],
    structural: false,
    selectors: [
      ".markdown-preview-view input[type='checkbox']",
      ".HyperMD-task-line",
    ],
    fallbackProperty: "backgroundColor",
    operators: ["hue", "chroma", "lightness"],
  },
];

export function eligibleTargets(
  root: ParentNode,
  settings: PluginSettings,
): TargetGroup[] {
  return TARGET_GROUPS.filter((target) => {
    if (!settings.targets[target.id]?.enabled) {
      return false;
    }

    if (target.structural) {
      return true;
    }

    return target.selectors?.some((selector) => hasVisibleElement(root, selector)) ?? false;
  });
}

/** Every target the user has switched on, regardless of current visibility. */
export function enabledTargets(settings: PluginSettings): TargetGroup[] {
  return TARGET_GROUPS.filter((target) => settings.targets[target.id]?.enabled);
}

/**
 * How prominent the target currently is on screen, as a soft weight in roughly
 * [0, 1]. Replaces the old hard "is any element visible" gate: an off-screen
 * group simply gets weight ~0 and is never perturbed, instead of being silently
 * dropped. Visible groups are weighted by the fraction of the viewport they
 * paint, so the joint sampler can co-move colours of comparable prominence.
 */
export function targetProminence(target: TargetGroup, root: ParentNode): number {
  const measured = measuredAreaFraction(root, target);
  const baseline = STRUCTURAL_PROMINENCE[target.id] ?? 0;
  return Math.max(measured, baseline);
}

function measuredAreaFraction(root: ParentNode, target: TargetGroup): number {
  const viewport = (window.innerWidth || 0) * (window.innerHeight || 0);
  if (viewport <= 0) {
    return 0;
  }

  let area = 0;
  for (const selector of target.selectors ?? []) {
    for (const element of Array.from(root.querySelectorAll(selector))) {
      if (element instanceof HTMLElement && isVisible(element)) {
        area += visibleArea(element);
      }
    }
  }

  return Math.min(1, area / viewport);
}

function visibleArea(element: HTMLElement): number {
  const rect = element.getBoundingClientRect();
  const width = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
  const height = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
  return width * height;
}

export function hasVisibleElement(root: ParentNode, selector: string): boolean {
  const elements = root.querySelectorAll(selector);
  for (const element of Array.from(elements)) {
    if (element instanceof HTMLElement && isVisible(element)) {
      return true;
    }
  }
  return false;
}

export function findRepresentativeElement(
  root: ParentNode,
  target: TargetGroup,
): HTMLElement | null {
  for (const selector of target.selectors ?? []) {
    const elements = root.querySelectorAll(selector);
    for (const element of Array.from(elements)) {
      if (element instanceof HTMLElement && isVisible(element)) {
        return element;
      }
    }
  }

  return root instanceof HTMLElement ? root : document.body;
}

function isVisible(element: HTMLElement): boolean {
  const style = window.getComputedStyle(element);
  if (style.display === "none" || style.visibility === "hidden") {
    return false;
  }

  const rect = element.getBoundingClientRect();
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.bottom >= 0 &&
    rect.right >= 0 &&
    rect.top <= window.innerHeight &&
    rect.left <= window.innerWidth
  );
}
