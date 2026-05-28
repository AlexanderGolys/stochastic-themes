import type { AcceptedSnapshot, OperatorKind, Proposal } from "./types";

export function statusText(params: {
  proposal: Proposal | null;
  latestAccepted: AcceptedSnapshot | null;
  effectsVisible: boolean;
}): string {
  if (!params.effectsVisible) {
    if (params.proposal) {
      return "ST: baseline preview";
    }

    if (params.latestAccepted) {
      return "ST: previous state";
    }

    return "ST: off";
  }

  const prefix = "ST:";

  if (params.proposal) {
    return `${prefix} ${changeText(params.proposal)} preview`;
  }

  if (params.latestAccepted) {
    return `${prefix} ${changeText(params.latestAccepted)} applied`;
  }

  return params.effectsVisible ? "ST: ready" : "ST: off";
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
  const sign = amount >= 0 ? "+" : "";

  if (operator === "hue") {
    return `${sign}${amount.toFixed(1)}deg`;
  }

  return `${sign}${amount.toFixed(3)}`;
}
