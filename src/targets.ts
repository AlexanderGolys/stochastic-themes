import type { PluginSettings, TargetGroup } from "./types";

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
    const mode = settings.targets[target.id]?.mode ?? "off";
    if (mode === "off") {
      return false;
    }
    return mode === "always" || targetIsVisible(root, target);
  });
}

/** Every target the user has switched on, regardless of current visibility. */
export function enabledTargets(settings: PluginSettings): TargetGroup[] {
  return TARGET_GROUPS.filter((target) => settings.targets[target.id]?.mode !== "off");
}

export function targetIsVisible(root: ParentNode, target: TargetGroup): boolean {
  return target.selectors?.some((selector) => hasVisibleElement(root, selector)) ?? false;
}

function visibleArea(element: HTMLElement, root: ParentNode = document.body): number {
  const rect = element.getBoundingClientRect();
  const rootRect = root instanceof HTMLElement
    ? root.getBoundingClientRect()
    : { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
  const left = Math.max(rect.left, rootRect.left, 0);
  const right = Math.min(rect.right, rootRect.right, window.innerWidth);
  const top = Math.max(rect.top, rootRect.top, 0);
  const bottom = Math.min(rect.bottom, rootRect.bottom, window.innerHeight);
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);
  return width * height;
}

export function hasVisibleElement(root: ParentNode, selector: string): boolean {
  const elements = root.querySelectorAll(selector);
  for (const element of Array.from(elements)) {
    if (element instanceof HTMLElement && isVisible(element, root)) {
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
      if (element instanceof HTMLElement && isVisible(element, root)) {
        return element;
      }
    }
  }

  return root instanceof HTMLElement ? root : document.body;
}

function isVisible(element: HTMLElement, root: ParentNode = document.body): boolean {
  const style = window.getComputedStyle(element);
  if (style.display === "none" || style.visibility === "hidden") {
    return false;
  }

  return visibleArea(element, root) >= 4;
}
