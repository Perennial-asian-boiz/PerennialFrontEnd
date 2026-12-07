import type { RiskLevel } from "../data";

export const riskComfortMinimumScores: Record<RiskLevel, number> = {
  Conservative: 80,
  Moderate: 50,
  High: 20,
};

export function meetsRiskComfort(score: number, risk: RiskLevel | "" | null) {
  return !risk || (Number.isFinite(score) && score >= riskComfortMinimumScores[risk] && score <= 100);
}
