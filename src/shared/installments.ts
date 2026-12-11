export type InstallmentTermMonths = 3 | 6 | 12;

export interface InstallmentPlanOption {
  months: InstallmentTermMonths;
  surchargeRate: number;
  surchargePercent: number;
  baseAmount: number;
  surchargeAmount: number;
  totalPayable: number;
  monthlyPayment: number;
}

export const IN_PERSON_INSTALLMENT_TERMS: ReadonlyArray<{
  months: InstallmentTermMonths;
  surchargeRate: number;
  surchargePercent: number;
}> = [
  { months: 3, surchargeRate: 0.1, surchargePercent: 10 },
  { months: 6, surchargeRate: 0.2, surchargePercent: 20 },
  { months: 12, surchargeRate: 0.4, surchargePercent: 40 },
];

export function calculateInstallmentPlan(
  baseAmount: number,
  months: InstallmentTermMonths
): InstallmentPlanOption {
  const safeBase = Number.isFinite(baseAmount) && baseAmount > 0 ? Math.round(baseAmount) : 0;
  const spec =
    IN_PERSON_INSTALLMENT_TERMS.find((t) => t.months === months) ||
    IN_PERSON_INSTALLMENT_TERMS[0];

  const surchargeAmount = Math.round(safeBase * spec.surchargeRate);
  const totalPayable = safeBase + surchargeAmount;
  const monthlyPayment = safeBase > 0 ? Math.round(totalPayable / spec.months) : 0;

  return {
    months: spec.months,
    surchargeRate: spec.surchargeRate,
    surchargePercent: spec.surchargePercent,
    baseAmount: safeBase,
    surchargeAmount,
    totalPayable,
    monthlyPayment,
  };
}

export function calculateAllInstallmentPlans(baseAmount: number): InstallmentPlanOption[] {
  return IN_PERSON_INSTALLMENT_TERMS.map((t) => calculateInstallmentPlan(baseAmount, t.months));
}
