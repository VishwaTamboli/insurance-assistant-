import type { ProductDocumentSelector } from '../api/types';

export const APPROVED_DOCUMENTS: ReadonlyArray<{
  filename: string;
  label: string;
  type: 'POLICY_WORDING' | 'CUSTOMER_INFORMATION_SHEET';
}> = [
  { filename: 'Aditya Birla.pdf', label: 'Aditya Birla · Policy wording', type: 'POLICY_WORDING' },
  { filename: 'Adityabirla CIS.pdf', label: 'Aditya Birla · Customer sheet', type: 'CUSTOMER_INFORMATION_SHEET' },
  { filename: 'HDFC.pdf', label: 'HDFC ERGO · Policy wording', type: 'POLICY_WORDING' },
  { filename: 'hdfc CIS.pdf', label: 'HDFC ERGO · Customer sheet', type: 'CUSTOMER_INFORMATION_SHEET' },
  { filename: 'ICICI.pdf', label: 'ICICI Lombard · Policy wording', type: 'POLICY_WORDING' },
  { filename: 'SBI.pdf', label: 'SBI General · Policy wording', type: 'POLICY_WORDING' },
  { filename: 'SBI CIS.pdf', label: 'SBI General · Customer sheet', type: 'CUSTOMER_INFORMATION_SHEET' },
];

interface Props {
  value: ProductDocumentSelector;
  onChange: (value: ProductDocumentSelector) => void;
}

export function DocumentPicker({ value, onChange }: Props) {
  const selected = value.sourceFilename ?? APPROVED_DOCUMENTS[0].filename;
  return (
    <label className="document-picker">
      <span>Document</span>
      <select
        aria-label="Policy document"
        value={selected}
        onChange={event => {
          const document = APPROVED_DOCUMENTS.find(item => item.filename === event.target.value) ?? APPROVED_DOCUMENTS[0];
          onChange({ sourceFilename: document.filename, documentType: document.type });
        }}
        className="policy-select document-select"
      >
        {APPROVED_DOCUMENTS.map(document => <option key={document.filename} value={document.filename}>{document.label}</option>)}
      </select>
    </label>
  );
}
