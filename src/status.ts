import type { AcceptedSnapshot, OperatorKind, Proposal } from "./types";
import { formatSignedRadiusValue, type RadiusKind } from "./settings-format";

export function statusText(params: {
  proposal: Proposal | null;
  latestAccepted: AcceptedSnapshot | null;
  effectsVisible: boolean;
}): string {
  if (!params.effectsVisible) {
    if (params.proposal) {
      return `ST: baseline (old), candidate hidden: ${changeText(params.proposal)}`;
    }

    if (params.latestAccepted) {
      return `ST: baseline (old), accepted hidden: ${changeText(params.latestAccepted)}`;
    }

    return "ST: off";
  }

  const prefix = "ST:";

  if (params.proposal) {
    return `${prefix} candidate (modified): ${changeText(params.proposal)}`;
  }

  if (params.latestAccepted) {
    return `${prefix} accepted (modified): ${changeText(params.latestAccepted)}`;
  }

  return "ST: seeking proposal";
}

function changeText(change: {
  targetLabel: string;
  operator: OperatorKind;
  amount: number;
}): string {
  return `${change.targetLabel} ${change.operator} ${formatAmount(
    change.operator,
    change.amount,
  )}`;
}

function formatAmount(operator: OperatorKind, amount: number): string {
  return formatSignedRadiusValue(operator as RadiusKind, amount);
}
