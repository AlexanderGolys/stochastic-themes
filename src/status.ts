import type { AcceptedSnapshot, Proposal } from "./types";

export function statusText(params: {
  proposal: Proposal | null;
  latestAccepted: AcceptedSnapshot | null;
  effectsVisible: boolean;
}): string {
  if (!params.effectsVisible) {
    if (params.proposal) {
      return `ST: baseline (old), candidate hidden: ${params.proposal.label}`;
    }

    if (params.latestAccepted) {
      return `ST: baseline (old), accepted hidden: ${params.latestAccepted.label}`;
    }

    return "ST: off";
  }

  const prefix = "ST:";

  if (params.proposal) {
    return `${prefix} candidate (modified): ${params.proposal.label}`;
  }

  if (params.latestAccepted) {
    return `${prefix} accepted (modified): ${params.latestAccepted.label}`;
  }

  return "ST: seeking proposal";
}
