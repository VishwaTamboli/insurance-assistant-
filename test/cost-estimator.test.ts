import test from 'node:test';
import assert from 'node:assert/strict';
import { estimatePremiums, simulateClaimCost } from '../src/cost/estimator.ts';

test('estimatePremiums returns all 4 insurers sorted lowest to highest with 18% GST and disclaimer', () => {
  const result = estimatePremiums({
    age: 30,
    sumInsuredLakhs: 10,
    zone: 'tier1',
    familyType: 'individual',
    voluntaryCopayPercent: 0,
  });

  assert.equal(result.estimates.length, 4);
  for (let i = 1; i < result.estimates.length; i += 1) {
    assert.ok(result.estimates[i - 1].annualMid <= result.estimates[i].annualMid);
  }
  const lowest = result.estimates[0];
  assert.equal(lowest.isLowest, true);
  assert.equal(lowest.gstAmount, Math.round(lowest.annualMid * 0.18));
  assert.equal(lowest.totalWithGstMid, lowest.annualMid + lowest.gstAmount);
  assert.match(result.disclaimer, /Indicative/i);
});

test('estimatePremiums scales up with age, sum insured, metro zone, and family size', () => {
  const young = estimatePremiums({ age: 24, sumInsuredLakhs: 5, zone: 'rest', familyType: 'individual', voluntaryCopayPercent: 0 });
  const seniorFamily = estimatePremiums({ age: 58, sumInsuredLakhs: 25, zone: 'metro', familyType: 'family_2a2c', voluntaryCopayPercent: 0 });
  assert.ok(seniorFamily.estimates[0].annualMid > young.estimates[0].annualMid * 5);
});

test('estimatePremiums reduces indicative premium when voluntary co-pay is opted', () => {
  const noCopay = estimatePremiums({ age: 35, sumInsuredLakhs: 10, zone: 'metro', familyType: 'individual', voluntaryCopayPercent: 0 });
  const withCopay = estimatePremiums({ age: 35, sumInsuredLakhs: 10, zone: 'metro', familyType: 'individual', voluntaryCopayPercent: 20 });
  assert.ok(withCopay.estimates[0].annualMid < noCopay.estimates[0].annualMid);
  assert.equal(withCopay.estimates[0].copayDiscountPercent, 15);
});

test('simulateClaimCost enforces HDFC ₹2,000 road ambulance cap and ICICI 10% higher-zone co-pay', () => {
  const result = simulateClaimCost({
    hospitalBill: 500000,
    sumInsured: 1000000,
    ambulanceExpense: 4500,
    consumablesPercent: 10,
    voluntaryCopayPercent: 0,
    deductible: 0,
    higherZoneTreatment: true,
    hasConsumablesRider: false,
  });

  const hdfc = result.simulations.find((sim) => sim.profile.id === 'hdfc')!;
  const icici = result.simulations.find((sim) => sim.profile.id === 'icici')!;

  const ambulanceDeduction = hdfc.breakdown.find((item) => item.label === 'Road ambulance cap excess');
  assert.ok(ambulanceDeduction);
  assert.equal(ambulanceDeduction.amount, 2500);
  assert.equal(ambulanceDeduction.sourceRef, 'hdfc CIS.pdf, p. 11');

  const zoneDeduction = icici.breakdown.find((item) => item.label === 'Higher-zone co-payment (10%)');
  assert.ok(zoneDeduction);
  assert.equal(zoneDeduction.sourceRef, 'ICICI.pdf, p. 58');

  for (const sim of result.simulations) {
    assert.equal(sim.insurerPays + sim.outOfPocket, sim.totalClaimed);
  }
});

test('simulateClaimCost applies consumables rider only for insurers supporting it and caps at Sum Insured', () => {
  const result = simulateClaimCost({
    hospitalBill: 1200000,
    sumInsured: 500000,
    ambulanceExpense: 0,
    consumablesPercent: 10,
    voluntaryCopayPercent: 10,
    deductible: 25000,
    higherZoneTreatment: false,
    hasConsumablesRider: true,
  });

  const sbi = result.simulations.find((sim) => sim.profile.id === 'sbi')!;
  const hdfc = result.simulations.find((sim) => sim.profile.id === 'hdfc')!;

  assert.equal(sbi.breakdown.find((b) => b.label.includes('Consumables'))?.amount, 0);
  assert.ok((hdfc.breakdown.find((b) => b.label.includes('consumables'))?.amount ?? 0) > 0);
  for (const sim of result.simulations) {
    assert.ok(sim.insurerPays <= 500000);
    assert.equal(sim.insurerPays + sim.outOfPocket, sim.totalClaimed);
  }
});
