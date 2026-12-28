import { useEffect, useState } from 'react';
import type { StageProgress } from '../hooks/useChat';
import type { DocumentInfo, PolicyInfo } from '../api/types';
import type { StageName } from '../api/stream';

// The live trail of workflow steps streamed while an answer is prepared. Each row becomes
// a tick with a label; the last one is active. The audit row shows its verdict, and a
// second 'research' row makes the revise loop visible.

const LABELS: Record<StageName, string> = {
  classify: 'Understanding your question',
  expand: 'Planning policy search queries',
  retrieve: 'Searching approved policy documents',
  research: 'Extracting relevant policy clauses',
  audit: 'Verifying claims against policy wording',
  'human-review': 'Flagging for human review',
  synthesize: 'Formatting verified answer',
};

export function StageTrail({
  progress,
  policy,
  document,
}: {
  progress: StageProgress[];
  policy: PolicyInfo | null;
  document: DocumentInfo | null;
}) {
  const [slowConnect, setSlowConnect] = useState(false);

  useEffect(() => {
    if (progress.length > 0) {
      setSlowConnect(false);
      return;
    }
    const timer = setTimeout(() => setSlowConnect(true), 5_000);
    return () => clearTimeout(timer);
  }, [progress.length]);

  return (
    <div className="stage-trail">
      <div className="stage-heading">
        <span className="pulse-dot" />
        <span>Preparing your answer</span>
        <span className="live-pill">LIVE</span>
      </div>
      <div className="stage-list">
        {progress.length === 0 ? (
          <div className="stage-row active">
            <span aria-hidden className="stage-spinner" />
            <span className="stage-label">
              {slowConnect
                ? 'Waking up the PolicyBridge server (first request after idle can take ~30–60s)…'
                : 'Connecting to PolicyBridge…'}
            </span>
          </div>
        ) : (
          progress.map(({ stage, audit }, index) => (
            <StageRow
              key={index}
              step={{ stage, audit }}
              active={index === progress.length - 1}
              revised={countOf(stage, progress, index) > 1}
            />
          ))
        )}
      </div>
      {(policy || document) && <ResolvedContextRow policy={policy} document={document} />}
    </div>
  );
}

function countOf(stage: StageName, progress: StageProgress[], throughIndex: number): number {
  return progress.slice(0, throughIndex + 1).filter(step => step.stage === stage).length;
}

function StageRow({ step, active, revised }: { step: StageProgress; active: boolean; revised: boolean }) {
  return (
    <div className={`stage-row ${active ? 'active' : 'complete'}`}>
      {active ? (
        <span aria-hidden className="stage-spinner" />
      ) : (
        <span aria-hidden className="stage-check">
          <svg viewBox="0 0 16 16" fill="none">
            <path d="M3.5 8.5 6.5 11.5 12.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      )}
      <span className="stage-label">
        {step.stage === 'research' && revised ? 'Reviewing the revised draft' : LABELS[step.stage]}
      </span>
      {step.audit?.verdict && <VerdictChip verdict={step.audit.verdict} />}
    </div>
  );
}

function VerdictChip({ verdict }: { verdict: 'pass' | 'revise' | 'reject' }) {
  return <span className={`verdict-chip ${verdict}`}>{verdict}</span>;
}

function ResolvedContextRow({ policy, document }: { policy: PolicyInfo | null; document: DocumentInfo | null }) {
  if (policy) {
    return (
      <div className="policy-row resolved">
        <svg className="context-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M5.5 3.5h6l3.5 3.5v9.5a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
        <span>
          In force: <strong>{policy.title}</strong>, version {policy.version}
        </span>
      </div>
    );
  }
  if (document) {
    return (
      <div className="policy-row resolved">
        <svg className="context-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M5.5 3.5h6l3.5 3.5v9.5a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
        <span>
          Matched document: <strong>{document.insurer}</strong> · {document.sourceFilename}
        </span>
      </div>
    );
  }
  return null;
}
