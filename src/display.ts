import type { AcceptedSnapshot, Overlay, Proposal } from "./types";

export function visibleMutationState(params: {
  overlay: Overlay;
  proposal: Proposal | null;
  activeAccepted: AcceptedSnapshot | null;
  effectsVisible: boolean;
}): { overlay: Overlay; proposal: Proposal | null } {
  if (params.effectsVisible) {
    return {
      overlay: params.overlay,
      proposal: params.proposal,
    };
  }

  if (params.proposal) {
    return {
      overlay: params.overlay,
      proposal: null,
    };
  }

  return {
    overlay: params.activeAccepted?.before ?? {},
    proposal: null,
  };
}
