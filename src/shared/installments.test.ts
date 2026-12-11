import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateAllInstallmentPlans, calculateInstallmentPlan } from './installments';

test('in-person installment terms calculate exact surcharges and monthly installments', () => {
  const plan3 = calculateInstallmentPlan(10_000_000, 3);
  assert.equal(plan3.surchargePercent, 10);
  assert.equal(plan3.surchargeAmount, 1_000_000);
  assert.equal(plan3.totalPayable, 11_000_000);
  assert.equal(plan3.monthlyPayment, 3_666_667);

  const plan6 = calculateInstallmentPlan(10_000_000, 6);
  assert.equal(plan6.surchargePercent, 20);
  assert.equal(plan6.surchargeAmount, 2_000_000);
  assert.equal(plan6.totalPayable, 12_000_000);
  assert.equal(plan6.monthlyPayment, 2_000_000);

  const plan12 = calculateInstallmentPlan(10_000_000, 12);
  assert.equal(plan12.surchargePercent, 40);
  assert.equal(plan12.surchargeAmount, 4_000_000);
  assert.equal(plan12.totalPayable, 14_000_000);
  assert.equal(plan12.monthlyPayment, 1_166_667);
});

test('all installment plans handle zero or invalid base amounts safely', () => {
  const plans = calculateAllInstallmentPlans(0);
  assert.equal(plans.length, 3);
  assert.deepEqual(
    plans.map((p) => p.months),
    [3, 6, 12]
  );
  for (const p of plans) {
    assert.equal(p.totalPayable, 0);
    assert.equal(p.monthlyPayment, 0);
  }
});
