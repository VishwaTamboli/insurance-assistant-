// Deterministic cost estimation engine for PolicyBridge.
//
// Strictly separated from the LLM verification pipeline: these calculations never invent
// policy wording or claim binding insurer quotes. Indicative premiums use structured market
// curves for side-by-side comparison, while claim simulations apply verified caps, co-pay
// options, deductibles, and wording rules drawn directly from the 7 approved PDFs.

export type CityZone = 'metro' | 'tier1' | 'rest';
export type FamilyType = 'individual' | 'couple' | 'family_2a1c' | 'family_2a2c';

export interface InsurerCostProfile {
  id: 'aditya-birla' | 'hdfc' | 'icici' | 'sbi';
  insurer: string;
  planName: string;
  wordingFilename: string;
  cisFilename: string | null;
  baseAnnual10LIndividualAge26To35: number; // INR, excl. GST
  ambulanceCapInr: number | null;
  ambulanceCapRef: string | null;
  zoneUpgradeCopayPercent: number;
  zoneUpgradeCopayRef: string | null;
  supportsVoluntaryCopay: boolean;
  voluntaryCopayRef: string | null;
  supportsConsumablesCover: boolean;
  consumablesRef: string | null;
  pedWaitingPeriod: string;
  claimSettlementSla: string;
  highlights: string[];
}

export const INSURER_COST_PROFILES: ReadonlyArray<InsurerCostProfile> = [
  {
    id: 'aditya-birla',
    insurer: 'Aditya Birla Health',
    planName: 'Activ One',
    wordingFilename: 'Aditya Birla.pdf',
    cisFilename: 'Adityabirla CIS.pdf',
    baseAnnual10LIndividualAge26To35: 11200,
    ambulanceCapInr: null,
    ambulanceCapRef: null,
    zoneUpgradeCopayPercent: 0,
    zoneUpgradeCopayRef: null,
    supportsVoluntaryCopay: true,
    voluntaryCopayRef: 'Aditya Birla.pdf',
    supportsConsumablesCover: true,
    consumablesRef: 'Adityabirla CIS.pdf',
    pedWaitingPeriod: '24–36 months',
    claimSettlementSla: '72h planned pre-auth',
    highlights: [
      '30-day initial wait (accidents exempt)',
      'Optional Cancer Booster add-on',
      'Optional consumables cover',
    ],
  },
  {
    id: 'hdfc',
    insurer: 'HDFC ERGO',
    planName: 'Group Health Insurance',
    wordingFilename: 'HDFC.pdf',
    cisFilename: 'hdfc CIS.pdf',
    baseAnnual10LIndividualAge26To35: 12400,
    ambulanceCapInr: 2000,
    ambulanceCapRef: 'hdfc CIS.pdf, p. 11',
    zoneUpgradeCopayPercent: 0,
    zoneUpgradeCopayRef: null,
    supportsVoluntaryCopay: true,
    voluntaryCopayRef: 'HDFC.pdf',
    supportsConsumablesCover: false,
    consumablesRef: null,
    pedWaitingPeriod: 'As per Policy Schedule',
    claimSettlementSla: '90d CI wait · 30d survival',
    highlights: [
      'Road ambulance capped at ₹2,000',
      '48-month maternity waiting period',
      'Critical illness benefit available',
    ],
  },
  {
    id: 'icici',
    insurer: 'ICICI Lombard',
    planName: 'Complete Health Insurance',
    wordingFilename: 'ICICI.pdf',
    cisFilename: null,
    baseAnnual10LIndividualAge26To35: 11800,
    ambulanceCapInr: null,
    ambulanceCapRef: null,
    zoneUpgradeCopayPercent: 10,
    zoneUpgradeCopayRef: 'ICICI.pdf, p. 58',
    supportsVoluntaryCopay: true,
    voluntaryCopayRef: 'ICICI.pdf, p. 58',
    supportsConsumablesCover: false,
    consumablesRef: null,
    pedWaitingPeriod: '24 months',
    claimSettlementSla: 'Day-care chemo & radiotherapy',
    highlights: [
      '24-month PED waiting period',
      'Zone-based co-pay if treated in higher zone',
      'Sub-limit pro-rata wording applies',
    ],
  },
  {
    id: 'sbi',
    insurer: 'SBI General',
    planName: 'Health Alpha',
    wordingFilename: 'SBI.pdf',
    cisFilename: 'SBI CIS.pdf',
    baseAnnual10LIndividualAge26To35: 9900,
    ambulanceCapInr: null,
    ambulanceCapRef: null,
    zoneUpgradeCopayPercent: 0,
    zoneUpgradeCopayRef: null,
    supportsVoluntaryCopay: true,
    voluntaryCopayRef: 'SBI CIS.pdf',
    supportsConsumablesCover: true,
    consumablesRef: 'SBI CIS.pdf, p. 2',
    pedWaitingPeriod: 'As per plan variant',
    claimSettlementSla: '15-day claim settlement SLA',
    highlights: [
      'Voluntary co-pay options: 10% / 20% / 30%',
      'Settles or rejects within 15 days',
      'Consumables cover option available',
    ],
  },
];

export const SUM_INSURED_OPTIONS_LAKHS = [5, 10, 15, 25, 50] as const;
export const VOLUNTARY_COPAY_OPTIONS = [0, 10, 20, 30] as const;
const GST_RATE = 0.18;

export interface PremiumInput {
  age: number;
  sumInsuredLakhs: number;
  zone: CityZone;
  familyType: FamilyType;
  voluntaryCopayPercent: number;
}

export interface InsurerPremiumEstimate {
  profile: InsurerCostProfile;
  annualMin: number;
  annualMid: number;
  annualMax: number;
  gstAmount: number;
  totalWithGstMin: number;
  totalWithGstMid: number;
  totalWithGstMax: number;
  monthlyEquivalent: number;
  copayDiscountPercent: number;
  isLowest: boolean;
}

export interface PremiumEstimateResult {
  input: PremiumInput;
  estimates: InsurerPremiumEstimate[];
  disclaimer: string;
}

export interface ClaimSimulationInput {
  hospitalBill: number;
  sumInsured: number;
  ambulanceExpense: number;
  consumablesPercent: number;
  voluntaryCopayPercent: number;
  deductible: number;
  higherZoneTreatment: boolean;
  hasConsumablesRider: boolean;
}

export interface ClaimDeductionItem {
  label: string;
  amount: number;
  note: string;
  sourceRef: string | null;
}

export interface InsurerClaimSimulation {
  profile: InsurerCostProfile;
  totalClaimed: number;
  insurerPays: number;
  outOfPocket: number;
  coveragePercent: number;
  appliedCopayPercent: number;
  breakdown: ClaimDeductionItem[];
  isBestPayout: boolean;
}

export interface ClaimSimulationResult {
  input: ClaimSimulationInput;
  simulations: InsurerClaimSimulation[];
  disclaimer: string;
}

const ZONE_FACTORS: Record<CityZone, number> = {
  metro: 1.18,
  tier1: 1.0,
  rest: 0.88,
};

const FAMILY_FACTORS: Record<FamilyType, number> = {
  individual: 1.0,
  couple: 1.72,
  family_2a1c: 2.05,
  family_2a2c: 2.35,
};

const SUM_INSURED_FACTORS: Record<number, number> = {
  5: 0.72,
  10: 1.0,
  15: 1.24,
  25: 1.56,
  50: 2.05,
};

const COPAY_DISCOUNT_PERCENT: Record<number, number> = {
  0: 0,
  10: 8,
  20: 15,
  30: 20,
};

function ageFactor(age: number): number {
  if (age <= 25) return 0.78;
  if (age <= 35) return 1.0;
  if (age <= 45) return 1.38;
  if (age <= 55) return 2.15;
  if (age <= 65) return 3.25;
  return 4.35;
}

function sumInsuredFactor(lakhs: number): number {
  if (lakhs in SUM_INSURED_FACTORS) return SUM_INSURED_FACTORS[lakhs];
  // Smooth interpolation for non-preset amounts.
  return Math.max(0.55, Math.min(2.6, 0.72 + ((lakhs - 5) / 45) * 1.33));
}

function roundTo50(value: number): number {
  return Math.round(value / 50) * 50;
}

export function estimatePremiums(raw: PremiumInput): PremiumEstimateResult {
  const age = Math.max(18, Math.min(75, Math.round(raw.age)));
  const sumInsuredLakhs = Math.max(5, Math.min(100, Number(raw.sumInsuredLakhs) || 10));
  const zone: CityZone = raw.zone in ZONE_FACTORS ? raw.zone : 'tier1';
  const familyType: FamilyType = raw.familyType in FAMILY_FACTORS ? raw.familyType : 'individual';
  const voluntaryCopayPercent = [0, 10, 20, 30].includes(raw.voluntaryCopayPercent)
    ? raw.voluntaryCopayPercent
    : 0;

  const input: PremiumInput = { age, sumInsuredLakhs, zone, familyType, voluntaryCopayPercent };
  const combinedFactor = ageFactor(age)
    * sumInsuredFactor(sumInsuredLakhs)
    * ZONE_FACTORS[zone]
    * FAMILY_FACTORS[familyType];

  const rawEstimates = INSURER_COST_PROFILES.map((profile) => {
    const discountPercent = profile.supportsVoluntaryCopay
      ? (COPAY_DISCOUNT_PERCENT[voluntaryCopayPercent] ?? 0)
      : 0;
    const discountFactor = 1 - discountPercent / 100;
    const annualMid = roundTo50(profile.baseAnnual10LIndividualAge26To35 * combinedFactor * discountFactor);
    const annualMin = roundTo50(annualMid * 0.92);
    const annualMax = roundTo50(annualMid * 1.08);
    const gstAmount = Math.round(annualMid * GST_RATE);
    const totalWithGstMin = Math.round(annualMin * (1 + GST_RATE));
    const totalWithGstMid = annualMid + gstAmount;
    const totalWithGstMax = Math.round(annualMax * (1 + GST_RATE));
    const monthlyEquivalent = Math.round(totalWithGstMid / 12);
    return {
      profile,
      annualMin,
      annualMid,
      annualMax,
      gstAmount,
      totalWithGstMin,
      totalWithGstMid,
      totalWithGstMax,
      monthlyEquivalent,
      copayDiscountPercent: discountPercent,
      isLowest: false,
    };
  });

  rawEstimates.sort((a, b) => a.annualMid - b.annualMid);
  if (rawEstimates.length > 0) {
    const lowest = rawEstimates[0].annualMid;
    for (const item of rawEstimates) {
      item.isLowest = item.annualMid === lowest;
    }
  }

  return {
    input,
    estimates: rawEstimates,
    disclaimer:
      'Indicative market estimates for comparison only (not binding insurer quotes). Actual premiums depend on medical underwriting, pin code, member ages, add-ons, and your Policy Schedule.',
  };
}

export function simulateClaimCost(raw: ClaimSimulationInput): ClaimSimulationResult {
  const hospitalBill = Math.max(0, Math.min(5_000_000, Math.round(raw.hospitalBill)));
  const sumInsured = Math.max(100_000, Math.min(10_000_000, Math.round(raw.sumInsured)));
  const ambulanceExpense = Math.max(0, Math.min(50_000, Math.round(raw.ambulanceExpense)));
  const consumablesPercent = Math.max(0, Math.min(30, Number(raw.consumablesPercent) || 0));
  const voluntaryCopayPercent = [0, 10, 20, 30].includes(raw.voluntaryCopayPercent)
    ? raw.voluntaryCopayPercent
    : 0;
  const deductible = Math.max(0, Math.min(500_000, Math.round(raw.deductible)));
  const higherZoneTreatment = Boolean(raw.higherZoneTreatment);
  const hasConsumablesRider = Boolean(raw.hasConsumablesRider);

  const input: ClaimSimulationInput = {
    hospitalBill,
    sumInsured,
    ambulanceExpense,
    consumablesPercent,
    voluntaryCopayPercent,
    deductible,
    higherZoneTreatment,
    hasConsumablesRider,
  };

  const totalClaimed = hospitalBill + ambulanceExpense;

  const simulations: InsurerClaimSimulation[] = INSURER_COST_PROFILES.map((profile) => {
    const breakdown: ClaimDeductionItem[] = [];
    let remaining = totalClaimed;

    // 1. Non-payable consumables (covered only when rider is selected and supported).
    const rawConsumables = Math.round((hospitalBill * consumablesPercent) / 100);
    if (rawConsumables > 0) {
      if (hasConsumablesRider && profile.supportsConsumablesCover) {
        breakdown.push({
          label: 'Consumables (covered by add-on)',
          amount: 0,
          note: 'Covered under selected consumables rider',
          sourceRef: profile.consumablesRef,
        });
      } else {
        const deducted = Math.min(remaining, rawConsumables);
        remaining -= deducted;
        breakdown.push({
          label: 'Non-payable consumables',
          amount: deducted,
          note: hasConsumablesRider
            ? `Rider not listed in ${profile.wordingFilename} (${consumablesPercent}% assumed non-payable)`
            : `${consumablesPercent}% of hospital bill (gloves, PPE, disposables)`,
          sourceRef: profile.wordingFilename,
        });
      }
    }

    // 2. Road ambulance sub-limit cap (e.g. HDFC ERGO CIS caps at ₹2,000).
    if (profile.ambulanceCapInr !== null && ambulanceExpense > profile.ambulanceCapInr) {
      const excess = Math.min(remaining, ambulanceExpense - profile.ambulanceCapInr);
      remaining -= excess;
      breakdown.push({
        label: 'Road ambulance cap excess',
        amount: excess,
        note: `Capped at ₹${profile.ambulanceCapInr.toLocaleString('en-IN')}`,
        sourceRef: profile.ambulanceCapRef,
      });
    }

    // 3. Annual deductible (before co-pay).
    if (deductible > 0 && remaining > 0) {
      const appliedDeductible = Math.min(remaining, deductible);
      remaining -= appliedDeductible;
      breakdown.push({
        label: 'Deductible',
        amount: appliedDeductible,
        note: 'Fixed out-of-pocket amount before insurer payout',
        sourceRef: null,
      });
    }

    // 4. Voluntary + zone-upgrade co-payment.
    const zoneCopay = higherZoneTreatment ? profile.zoneUpgradeCopayPercent : 0;
    const appliedCopayPercent = Math.min(100, voluntaryCopayPercent + zoneCopay);
    if (voluntaryCopayPercent > 0 && remaining > 0) {
      const voluntaryAmt = Math.min(remaining, Math.round((remaining * voluntaryCopayPercent) / 100));
      remaining -= voluntaryAmt;
      breakdown.push({
        label: `Voluntary co-payment (${voluntaryCopayPercent}%)`,
        amount: voluntaryAmt,
        note: 'Selected co-pay share on admissible claim',
        sourceRef: profile.voluntaryCopayRef,
      });
    }
    if (zoneCopay > 0 && remaining > 0) {
      const zoneAmt = Math.min(remaining, Math.round((remaining * zoneCopay) / 100));
      remaining -= zoneAmt;
      breakdown.push({
        label: `Higher-zone co-payment (${zoneCopay}%)`,
        amount: zoneAmt,
        note: 'Applies when treated in a higher city zone than opted',
        sourceRef: profile.zoneUpgradeCopayRef,
      });
    }

    // 5. Sum Insured ceiling.
    if (remaining > sumInsured) {
      const overLimit = remaining - sumInsured;
      remaining = sumInsured;
      breakdown.push({
        label: 'Above Sum Insured limit',
        amount: overLimit,
        note: `Exceeds selected ₹${(sumInsured / 100_000).toFixed(sumInsured % 100_000 === 0 ? 0 : 1)}L Sum Insured`,
        sourceRef: profile.wordingFilename,
      });
    }

    const insurerPays = Math.max(0, Math.min(totalClaimed, remaining));
    const outOfPocket = totalClaimed - insurerPays;
    const coveragePercent = totalClaimed > 0 ? Math.round((insurerPays / totalClaimed) * 100) : 100;

    return {
      profile,
      totalClaimed,
      insurerPays,
      outOfPocket,
      coveragePercent,
      appliedCopayPercent,
      breakdown,
      isBestPayout: false,
    };
  });

  simulations.sort((a, b) => b.insurerPays - a.insurerPays);
  if (simulations.length > 0) {
    const best = simulations[0].insurerPays;
    for (const sim of simulations) {
      sim.isBestPayout = sim.insurerPays === best;
    }
  }

  return {
    input,
    simulations,
    disclaimer:
      'Illustrative claim breakdown based on policy caps/co-pay wording and your inputs. Exact admissibility depends on diagnosis, room category, waiting periods, exclusions, and final Policy Schedule terms.',
  };
}
