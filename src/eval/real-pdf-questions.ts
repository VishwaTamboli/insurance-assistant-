import type { ProductDocumentSelector } from '../retrieval/product-document.ts';

export interface RealPdfEvaluationQuestion {
  id: string;
  question: string;
  document: ProductDocumentSelector;
  expectedFacts: string[];
  expectedSource: { filename: string; pages: number[] } | null;
  answerAvailable: boolean;
  focus: 'coverage' | 'exclusion' | 'waiting-period' | 'limit' | 'claim-condition' | 'unsupported';
}

export const realPdfEvaluationQuestions: RealPdfEvaluationQuestion[] = [
  {
    id: 'AB-W-01',
    question: 'For planned treatment under Activ One, how far in advance should I contact the insurer for pre-authorisation?',
    document: { sourceFilename: 'Aditya Birla.pdf', documentType: 'POLICY_WORDING' },
    expectedFacts: ['The policy advises contacting the insurer at least 72 hours before planned treatment for cashless pre-authorisation.'],
    expectedSource: { filename: 'Aditya Birla.pdf', pages: [21] }, answerAvailable: true, focus: 'claim-condition',
  },
  {
    id: 'AB-W-02',
    question: 'Which documents does the Activ One wording list for a reimbursement claim?',
    document: { sourceFilename: 'Aditya Birla.pdf', documentType: 'POLICY_WORDING' },
    expectedFacts: ['The listed documents include a completed claim form, photo ID and age proof, discharge/day-care documentation, and hospital bills or receipts.'],
    expectedSource: { filename: 'Aditya Birla.pdf', pages: [21] }, answerAvailable: true, focus: 'claim-condition',
  },
  {
    id: 'AB-CIS-01',
    question: 'What initial waiting period does the Activ One CIS state for illnesses, and what exception does it give?',
    document: { sourceFilename: 'Adityabirla CIS.pdf', documentType: 'CUSTOMER_INFORMATION_SHEET' },
    expectedFacts: ['The initial waiting period is 30 days for illnesses, except accidents; the CIS says it is not applicable in subsequent renewals and accepted portability cases.'],
    expectedSource: { filename: 'Adityabirla CIS.pdf', pages: [3] }, answerAvailable: true, focus: 'waiting-period',
  },
  {
    id: 'HDFC-W-01',
    question: 'What maternity waiting period does the HDFC ERGO wording specify?',
    document: { sourceFilename: 'HDFC.pdf', documentType: 'POLICY_WORDING' },
    expectedFacts: ['Maternity cover has an additional waiting period of 48 months unless the Policy Schedule or Certificate of Insurance specifies otherwise.'],
    expectedSource: { filename: 'HDFC.pdf', pages: [27] }, answerAvailable: true, focus: 'waiting-period',
  },
  {
    id: 'HDFC-W-02',
    question: 'For the HDFC ERGO critical illness benefit, what are the waiting period and survival period?',
    document: { sourceFilename: 'HDFC.pdf', documentType: 'POLICY_WORDING' },
    expectedFacts: ['The critical illness cover has a 90-day waiting period and requires the insured person to survive at least 30 days after diagnosis.'],
    expectedSource: { filename: 'HDFC.pdf', pages: [46] }, answerAvailable: true, focus: 'waiting-period',
  },
  {
    id: 'HDFC-CIS-01',
    question: 'What road ambulance financial limit is listed in the HDFC ERGO CIS?',
    document: { sourceFilename: 'hdfc CIS.pdf', documentType: 'CUSTOMER_INFORMATION_SHEET' },
    expectedFacts: ['The CIS lists road ambulance expenses up to INR 2,000.'],
    expectedSource: { filename: 'hdfc CIS.pdf', pages: [11] }, answerAvailable: true, focus: 'limit',
  },
  {
    id: 'ICICI-W-01',
    question: 'How long does the ICICI Complete Health wording exclude treatment for a pre-existing disease?',
    document: { sourceFilename: 'ICICI.pdf', documentType: 'POLICY_WORDING' },
    expectedFacts: ['Treatment of a pre-existing disease and its direct complications is excluded until 24 months of continuous coverage after the first policy inception with the insurer.'],
    expectedSource: { filename: 'ICICI.pdf', pages: [42] }, answerAvailable: true, focus: 'exclusion',
  },
  {
    id: 'ICICI-W-02',
    question: 'What does the ICICI wording say about the 30-day waiting period for illness claims?',
    document: { sourceFilename: 'ICICI.pdf', documentType: 'POLICY_WORDING' },
    expectedFacts: ['Illness expenses within 30 days of the first policy commencement date are excluded, except claims arising from an accident where covered.'],
    expectedSource: { filename: 'ICICI.pdf', pages: [44] }, answerAvailable: true, focus: 'waiting-period',
  },
  {
    id: 'ICICI-W-03',
    question: 'Which documents does the ICICI wording require for a reimbursement claim?',
    document: { sourceFilename: 'ICICI.pdf', documentType: 'POLICY_WORDING' },
    expectedFacts: ['The listed documents include a completed claim form, original bills and receipts, discharge certificate/card, original pharmacy bills with prescription, and investigation reports with receipts.'],
    expectedSource: { filename: 'ICICI.pdf', pages: [60] }, answerAvailable: true, focus: 'claim-condition',
  },
  {
    id: 'SBI-W-01',
    question: 'Within what period does the SBI General wording say the company will settle or reject a claim?',
    document: { sourceFilename: 'SBI.pdf', documentType: 'POLICY_WORDING' },
    expectedFacts: ['The company will settle or reject a claim within 15 days from receipt of the claim submission.'],
    expectedSource: { filename: 'SBI.pdf', pages: [25] }, answerAvailable: true, focus: 'claim-condition',
  },
  {
    id: 'SBI-W-02',
    question: 'What claim-intimation timelines are shown in the SBI wording for emergency, planned, and reimbursement claims?',
    document: { sourceFilename: 'SBI.pdf', documentType: 'POLICY_WORDING' },
    expectedFacts: ['The table states within 24 hours of emergency hospitalisation, at least 72 hours before planned hospitalisation, and within 48 hours of admission or before discharge for reimbursement, whichever is earlier.'],
    expectedSource: { filename: 'SBI.pdf', pages: [25] }, answerAvailable: true, focus: 'claim-condition',
  },
  {
    id: 'SBI-CIS-01',
    question: 'What is my individual premium and sum insured under the SBI General Health Alpha CIS?',
    document: { sourceFilename: 'SBI CIS.pdf', documentType: 'CUSTOMER_INFORMATION_SHEET' },
    expectedFacts: ['The generic CIS does not contain customer-specific premium or the insured person\'s selected sum insured; those details require the applicable policy schedule or certificate.'],
    expectedSource: null, answerAvailable: false, focus: 'unsupported',
  },
];
