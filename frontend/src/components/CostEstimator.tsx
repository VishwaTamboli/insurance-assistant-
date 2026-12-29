import { useMemo, useState } from 'react';
import type { ProductDocumentSelector } from '../api/types';
import {
  DEDUCTIBLE_OPTIONS,
  SUM_INSURED_OPTIONS_LAKHS,
  VOLUNTARY_COPAY_OPTIONS,
  estimatePremiums,
  formatInr,
  formatLakhs,
  simulateClaimCost,
  type CityZone,
  type EstimatorTab,
  type FamilyType,
} from '../utils/costEstimator';

interface Props {
  activeTab: EstimatorTab;
  onTabChange: (tab: EstimatorTab) => void;
  onVerifyInChat: (question: string, document: ProductDocumentSelector) => void;
  pending: boolean;
}

const ZONE_OPTIONS: ReadonlyArray<{ value: CityZone; label: string; hint: string }> = [
  { value: 'metro', label: 'Metro', hint: 'Mumbai, Delhi NCR, Bengaluru, etc.' },
  { value: 'tier1', label: 'Tier 1', hint: 'Pune, Ahmedabad, Jaipur, etc.' },
  { value: 'rest', label: 'Rest of India', hint: 'Tier 2/3 cities & towns' },
];

const FAMILY_OPTIONS: ReadonlyArray<{ value: FamilyType; label: string }> = [
  { value: 'individual', label: '1 Adult (Individual)' },
  { value: 'couple', label: '2 Adults (Couple)' },
  { value: 'family_2a1c', label: '2 Adults + 1 Child' },
  { value: 'family_2a2c', label: '2 Adults + 2 Children' },
];

export function CostEstimator({ activeTab, onTabChange, onVerifyInChat, pending }: Props) {
  // Premium Estimator state
  const [age, setAge] = useState(30);
  const [sumInsuredLakhs, setSumInsuredLakhs] = useState<number>(10);
  const [zone, setZone] = useState<CityZone>('metro');
  const [familyType, setFamilyType] = useState<FamilyType>('individual');
  const [premiumCopay, setPremiumCopay] = useState<number>(0);

  // Claim Cost Simulator state
  const [hospitalBill, setHospitalBill] = useState(500000);
  const [claimSumInsured, setClaimSumInsured] = useState(1000000);
  const [ambulanceExpense, setAmbulanceExpense] = useState(4500);
  const [consumablesPercent, setConsumablesPercent] = useState(10);
  const [claimCopay, setClaimCopay] = useState(0);
  const [deductible, setDeductible] = useState(0);
  const [higherZoneTreatment, setHigherZoneTreatment] = useState(false);
  const [hasConsumablesRider, setHasConsumablesRider] = useState(false);

  const premiumResult = useMemo(
    () => estimatePremiums({ age, sumInsuredLakhs, zone, familyType, voluntaryCopayPercent: premiumCopay }),
    [age, sumInsuredLakhs, zone, familyType, premiumCopay],
  );

  const claimResult = useMemo(
    () =>
      simulateClaimCost({
        hospitalBill,
        sumInsured: claimSumInsured,
        ambulanceExpense,
        consumablesPercent,
        voluntaryCopayPercent: claimCopay,
        deductible,
        higherZoneTreatment,
        hasConsumablesRider,
      }),
    [hospitalBill, claimSumInsured, ambulanceExpense, consumablesPercent, claimCopay, deductible, higherZoneTreatment, hasConsumablesRider],
  );

  return (
    <div className="feature-view estimator-view">
      <div className="feature-hero estimator-hero">
        <div className="feature-badge">Deterministic Calculator · Zero LLM Hallucination</div>
        <h2>Cost &amp; Claim Estimator</h2>
        <p>
          Compare indicative annual premiums side by side, or simulate what you would pay out of pocket for a real hospital bill using caps and co-pay clauses from your approved PDFs.
        </p>

        <div className="estimator-tabs" role="tablist" aria-label="Cost estimator modes">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'premium'}
            className={`estimator-tab ${activeTab === 'premium' ? 'active' : ''}`}
            onClick={() => onTabChange('premium')}
          >
            Indicative Premium Estimator
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'claim'}
            className={`estimator-tab ${activeTab === 'claim' ? 'active' : ''}`}
            onClick={() => onTabChange('claim')}
          >
            Out-of-Pocket Claim Simulator
          </button>
        </div>
      </div>

      {activeTab === 'premium' ? (
        <>
          <section className="estimator-controls" aria-label="Premium estimator inputs">
            <div className="control-grid">
              <div className="control-group">
                <div className="control-label-row">
                  <label htmlFor="est-age">Eldest Member Age</label>
                  <span className="control-value">{age} yrs</span>
                </div>
                <input
                  id="est-age"
                  type="range"
                  min={18}
                  max={75}
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value))}
                  className="range-input"
                />
                <div className="range-bounds"><span>18 yrs</span><span>75 yrs</span></div>
              </div>

              <div className="control-group">
                <label htmlFor="est-family">Coverage Type</label>
                <select
                  id="est-family"
                  value={familyType}
                  onChange={(e) => setFamilyType(e.target.value as FamilyType)}
                  className="estimator-select"
                >
                  {FAMILY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div className="control-group">
                <label htmlFor="est-zone">City Zone</label>
                <select
                  id="est-zone"
                  value={zone}
                  onChange={(e) => setZone(e.target.value as CityZone)}
                  className="estimator-select"
                >
                  {ZONE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label} — {opt.hint}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="control-grid two-col">
              <div className="control-group">
                <span className="control-label-static">Sum Insured</span>
                <div className="pill-group">
                  {SUM_INSURED_OPTIONS_LAKHS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      className={`pill-btn ${sumInsuredLakhs === val ? 'active' : ''}`}
                      onClick={() => setSumInsuredLakhs(val)}
                    >
                      ₹{val}L
                    </button>
                  ))}
                </div>
              </div>

              <div className="control-group">
                <span className="control-label-static">Voluntary Co-pay (lowers premium)</span>
                <div className="pill-group">
                  {VOLUNTARY_COPAY_OPTIONS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      className={`pill-btn ${premiumCopay === val ? 'active' : ''}`}
                      onClick={() => setPremiumCopay(val)}
                    >
                      {val}%
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <div className="estimate-grid">
            {premiumResult.estimates.map((est) => (
              <article key={est.profile.id} className={`estimate-card ${est.isLowest ? 'highlighted' : ''}`}>
                <div className="estimate-card-head">
                  <div>
                    <strong>{est.profile.insurer}</strong>
                    <small>{est.profile.planName}</small>
                  </div>
                  {est.isLowest && <span className="lowest-badge">Lowest est.</span>}
                </div>

                <div className="price-block">
                  <span className="price-caption">Indicative annual (incl. 18% GST)</span>
                  <div className="price-main">
                    {formatInr(est.totalWithGstMin)} – {formatInr(est.totalWithGstMax)}
                  </div>
                  <div className="price-meta">
                    ~{formatInr(est.monthlyEquivalent)}/mo · Base {formatInr(est.annualMid)} + {formatInr(est.gstAmount)} GST
                    {est.copayDiscountPercent > 0 ? ` (${est.copayDiscountPercent}% co-pay disc.)` : ''}
                  </div>
                </div>

                <div className="estimate-facts">
                  <div><span>PED Wait</span><strong>{est.profile.pedWaitingPeriod}</strong></div>
                  <div><span>Key SLA</span><strong>{est.profile.claimSettlementSla}</strong></div>
                </div>

                <ul className="estimate-highlights">
                  {est.profile.highlights.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>

                <button
                  type="button"
                  className="estimate-chat-btn"
                  disabled={pending}
                  onClick={() =>
                    onVerifyInChat(
                      `Summarise the key benefits, co-payment rules, waiting periods, and exclusions in ${est.profile.insurer}.`,
                      { sourceFilename: est.profile.wordingFilename, documentType: 'POLICY_WORDING' },
                    )
                  }
                >
                  Verify wording in Chat →
                </button>
              </article>
            ))}
          </div>

          <p className="estimator-disclaimer">{premiumResult.disclaimer}</p>
        </>
      ) : (
        <>
          <section className="estimator-controls" aria-label="Claim simulator inputs">
            <div className="control-grid">
              <div className="control-group">
                <div className="control-label-row">
                  <label htmlFor="claim-bill">Hospital Bill</label>
                  <span className="control-value">{formatInr(hospitalBill)}</span>
                </div>
                <input
                  id="claim-bill"
                  type="range"
                  min={50000}
                  max={2500000}
                  step={25000}
                  value={hospitalBill}
                  onChange={(e) => setHospitalBill(Number(e.target.value))}
                  className="range-input"
                />
                <div className="range-bounds"><span>₹50K</span><span>₹25L</span></div>
              </div>

              <div className="control-group">
                <div className="control-label-row">
                  <label htmlFor="claim-ambulance">Road Ambulance</label>
                  <span className="control-value">{formatInr(ambulanceExpense)}</span>
                </div>
                <input
                  id="claim-ambulance"
                  type="range"
                  min={0}
                  max={10000}
                  step={500}
                  value={ambulanceExpense}
                  onChange={(e) => setAmbulanceExpense(Number(e.target.value))}
                  className="range-input"
                />
                <div className="range-bounds"><span>₹0</span><span>₹10,000</span></div>
              </div>

              <div className="control-group">
                <div className="control-label-row">
                  <label htmlFor="claim-consumables">Consumables (% of bill)</label>
                  <span className="control-value">{consumablesPercent}%</span>
                </div>
                <input
                  id="claim-consumables"
                  type="range"
                  min={0}
                  max={20}
                  step={1}
                  value={consumablesPercent}
                  onChange={(e) => setConsumablesPercent(Number(e.target.value))}
                  className="range-input"
                />
                <div className="range-bounds"><span>0%</span><span>20%</span></div>
              </div>
            </div>

            <div className="control-grid three-col">
              <div className="control-group">
                <span className="control-label-static">Policy Sum Insured</span>
                <div className="pill-group">
                  {[500000, 1000000, 1500000, 2500000].map((val) => (
                    <button
                      key={val}
                      type="button"
                      className={`pill-btn ${claimSumInsured === val ? 'active' : ''}`}
                      onClick={() => setClaimSumInsured(val)}
                    >
                      {formatLakhs(val)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="control-group">
                <span className="control-label-static">Voluntary Co-pay</span>
                <div className="pill-group">
                  {VOLUNTARY_COPAY_OPTIONS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      className={`pill-btn ${claimCopay === val ? 'active' : ''}`}
                      onClick={() => setClaimCopay(val)}
                    >
                      {val}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="control-group">
                <span className="control-label-static">Deductible</span>
                <div className="pill-group">
                  {DEDUCTIBLE_OPTIONS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      className={`pill-btn ${deductible === val ? 'active' : ''}`}
                      onClick={() => setDeductible(val)}
                    >
                      {val === 0 ? '₹0' : `₹${val / 1000}K`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="toggle-row">
              <label className="estimator-toggle">
                <input
                  type="checkbox"
                  checked={higherZoneTreatment}
                  onChange={(e) => setHigherZoneTreatment(e.target.checked)}
                />
                <span>Treatment taken in a higher city zone than opted</span>
              </label>
              <label className="estimator-toggle">
                <input
                  type="checkbox"
                  checked={hasConsumablesRider}
                  onChange={(e) => setHasConsumablesRider(e.target.checked)}
                />
                <span>Include consumables cover add-on rider</span>
              </label>
            </div>
          </section>

          <div className="estimate-grid">
            {claimResult.simulations.map((sim) => (
              <article key={sim.profile.id} className={`estimate-card ${sim.isBestPayout ? 'highlighted' : ''}`}>
                <div className="estimate-card-head">
                  <div>
                    <strong>{sim.profile.insurer}</strong>
                    <small>{sim.profile.planName}</small>
                  </div>
                  {sim.isBestPayout && <span className="lowest-badge">Best payout</span>}
                </div>

                <div className="claim-kpi-row">
                  <div className="claim-kpi insurer">
                    <span>Insurer pays</span>
                    <strong>{formatInr(sim.insurerPays)}</strong>
                  </div>
                  <div className="claim-kpi oop">
                    <span>You pay out-of-pocket</span>
                    <strong>{formatInr(sim.outOfPocket)}</strong>
                  </div>
                </div>

                <div className="claim-bar-wrap">
                  <div className="claim-bar" aria-label={`${sim.coveragePercent}% covered`}>
                    <div className="claim-bar-fill" style={{ width: `${sim.coveragePercent}%` }} />
                  </div>
                  <span className="claim-bar-label">
                    {sim.coveragePercent}% of {formatInr(sim.totalClaimed)} covered
                  </span>
                </div>

                <div className="claim-breakdown">
                  {sim.breakdown.length === 0 ? (
                    <p className="claim-zero-note">No deductions applied for the selected inputs.</p>
                  ) : (
                    sim.breakdown.map((item, idx) => (
                      <div key={idx} className="claim-breakdown-row">
                        <div>
                          <strong>{item.label}</strong>
                          <small>
                            {item.note}
                            {item.sourceRef ? ` · ${item.sourceRef}` : ''}
                          </small>
                        </div>
                        <span className={item.amount === 0 ? 'covered-amt' : 'deducted-amt'}>
                          {item.amount === 0 ? '₹0' : `−${formatInr(item.amount)}`}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <button
                  type="button"
                  className="estimate-chat-btn"
                  disabled={pending}
                  onClick={() =>
                    onVerifyInChat(
                      `What co-payment, deductible, and sub-limit clauses apply in ${sim.profile.insurer}?`,
                      { sourceFilename: sim.profile.wordingFilename, documentType: 'POLICY_WORDING' },
                    )
                  }
                >
                  Ask about co-pays &amp; limits →
                </button>
              </article>
            ))}
          </div>

          <p className="estimator-disclaimer">{claimResult.disclaimer}</p>
        </>
      )}
    </div>
  );
}
