import type { ProductDocumentSelector } from '../api/types';

export interface ApprovedDocumentItem {
  filename: string;
  insurer: string;
  shortLabel: string;
  label: string;
  type: 'POLICY_WORDING' | 'CUSTOMER_INFORMATION_SHEET';
  typeLabel: string;
}

export const APPROVED_DOCUMENTS: ReadonlyArray<ApprovedDocumentItem> = [
  {
    filename: 'Aditya Birla.pdf',
    insurer: 'Aditya Birla',
    shortLabel: 'Aditya Birla · Wording',
    label: 'Aditya Birla — Policy Wording',
    type: 'POLICY_WORDING',
    typeLabel: 'Policy Wording',
  },
  {
    filename: 'Adityabirla CIS.pdf',
    insurer: 'Aditya Birla',
    shortLabel: 'Aditya Birla · CIS',
    label: 'Aditya Birla — Customer Info Sheet',
    type: 'CUSTOMER_INFORMATION_SHEET',
    typeLabel: 'Customer Information Sheet',
  },
  {
    filename: 'HDFC.pdf',
    insurer: 'HDFC ERGO',
    shortLabel: 'HDFC ERGO · Wording',
    label: 'HDFC ERGO — Policy Wording',
    type: 'POLICY_WORDING',
    typeLabel: 'Policy Wording',
  },
  {
    filename: 'hdfc CIS.pdf',
    insurer: 'HDFC ERGO',
    shortLabel: 'HDFC ERGO · CIS',
    label: 'HDFC ERGO — Customer Info Sheet',
    type: 'CUSTOMER_INFORMATION_SHEET',
    typeLabel: 'Customer Information Sheet',
  },
  {
    filename: 'ICICI.pdf',
    insurer: 'ICICI Lombard',
    shortLabel: 'ICICI Lombard · Wording',
    label: 'ICICI Lombard — Policy Wording',
    type: 'POLICY_WORDING',
    typeLabel: 'Policy Wording',
  },
  {
    filename: 'SBI.pdf',
    insurer: 'SBI General',
    shortLabel: 'SBI General · Wording',
    label: 'SBI General — Policy Wording',
    type: 'POLICY_WORDING',
    typeLabel: 'Policy Wording',
  },
  {
    filename: 'SBI CIS.pdf',
    insurer: 'SBI General',
    shortLabel: 'SBI General · CIS',
    label: 'SBI General — Customer Info Sheet',
    type: 'CUSTOMER_INFORMATION_SHEET',
    typeLabel: 'Customer Information Sheet',
  },
];

interface Props {
  value: ProductDocumentSelector | undefined;
  onChange: (value: ProductDocumentSelector | undefined) => void;
}

export function DocumentPicker({ value, onChange }: Props) {
  const selected = value?.sourceFilename ?? '';

  return (
    <label className="document-picker">
      <svg className="picker-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M5.5 3.5h6l3.5 3.5v9.5a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M11.5 3.5V7H15M7.5 10.5h5M7.5 13.5h3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span className="picker-label">Scope</span>
      <select
        aria-label="Policy document scope"
        value={selected}
        onChange={event => {
          const filename = event.target.value;
          if (!filename) {
            onChange(undefined);
            return;
          }
          const doc = APPROVED_DOCUMENTS.find(item => item.filename === filename);
          onChange(doc ? { sourceFilename: doc.filename, documentType: doc.type } : undefined);
        }}
        className="policy-select document-select"
      >
        <option value="">All approved policies (7)</option>
        {APPROVED_DOCUMENTS.map(doc => (
          <option key={doc.filename} value={doc.filename}>
            {doc.label}
          </option>
        ))}
      </select>
    </label>
  );
}
