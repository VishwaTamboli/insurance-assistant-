import { useId, useState } from 'react';
import type { AnswerResponse, DocumentInfo } from '../api/types';
import { AnswerMarkdown } from './AnswerMarkdown';

// Renders one assistant answer according to how the run ended (the server's status, not
// any client-side judgment): answered with citations, human-review with its amber note,
// or a plain refusal. The answer text is shown verbatim from the API.

const STATUS_BADGE: Record<AnswerResponse['status'], { label: string } | null> = {
  answered: null,
  'human-review': { label: 'Sent for human review' },
  refused: { label: 'Out of scope' },
};

export function AnswerCard({
  response,
  expandSourcesByDefault = false,
  onOpenEstimator,
}: {
  response: AnswerResponse;
  expandSourcesByDefault?: boolean;
  onOpenEstimator?: (tab: 'premium' | 'claim') => void;
}) {
  const badge = STATUS_BADGE[response.status];
  const citationPrefix = `citation-${useId().replace(/:/g, '')}`;
  const [copied, setCopied] = useState(false);
  const showCostCta = Boolean(onOpenEstimator)
    && response.status === 'answered'
    && (response.intent?.topic === 'comparison'
      || response.intent?.topic === 'cost'
      || /premiums?|exact treatment costs?|individual premium|lowest cost/i.test(response.answer));

  async function copyAnswer() {
    try {
      await navigator.clipboard.writeText(response.answer);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts.
    }
  }

  return (
    <article className={`answer-card status-${response.status}`}>
      <div className="answer-card-header">
        <div className="answer-card-meta">
          {badge && (
            <div className="status-badge">
              <span aria-hidden="true">{response.status === 'human-review' ? '◷' : '!'}</span>
              {badge.label}
            </div>
          )}
          {response.policy && <PolicyHeading policy={response.policy} />}
          {!response.policy && response.document && <DocumentHeading document={response.document} />}
        </div>
        <button
          type="button"
          className={`copy-button ${copied ? 'copied' : ''}`}
          onClick={() => void copyAnswer()}
          title="Copy answer"
          aria-label="Copy answer to clipboard"
        >
          {copied ? (
            <>
              <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M3.5 8.5 6.5 11.5 12.5 4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>Copied</span>
            </>
          ) : (
            <>
              <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <rect x="5.5" y="5.5" width="7.5" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
                <path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v6A1.5 1.5 0 0 0 4 11.5h1.5" stroke="currentColor" strokeWidth="1.4" />
              </svg>
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      {response.clarificationError && (
        <p className="clarification-note">{response.clarificationError}</p>
      )}

      <AnswerMarkdown text={response.answer} citationPrefix={citationPrefix} />

      {showCostCta && onOpenEstimator && (
        <div className="answer-cost-cta">
          <div className="answer-cost-cta-text">
            <strong>Need numbers to compare?</strong>
            <span>Check indicative annual premiums or simulate an out-of-pocket hospital bill.</span>
          </div>
          <div className="answer-cost-cta-actions">
            <button type="button" onClick={() => onOpenEstimator('premium')}>
              Estimate Premiums
            </button>
            <button type="button" className="secondary" onClick={() => onOpenEstimator('claim')}>
              Simulate Claim Bill
            </button>
          </div>
        </div>
      )}

      {response.citations.length > 0 && <Citations citations={response.citations} citationPrefix={citationPrefix} />}
      {response.sources.length > 0 && (
        <Sources sources={response.sources} defaultOpen={expandSourcesByDefault} />
      )}
      {response.audit && (
        <AuditNote verdict={response.audit.verdict} confidence={response.audit.confidence} revisions={response.revisions} />
      )}
    </article>
  );
}

function PolicyHeading({ policy }: { policy: NonNullable<AnswerResponse['policy']> }) {
  return (
    <div className="policy-context">
      <svg className="context-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M5.5 3.5h6l3.5 3.5v9.5a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <strong>{policy.title}</strong>
      <span>version {policy.version} · effective {policy.effectiveFrom}</span>
    </div>
  );
}

function DocumentHeading({ document }: { document: DocumentInfo }) {
  const docType = document.documentType.replaceAll('_', ' ').toLowerCase();
  return (
    <div className="policy-context">
      <svg className="context-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M5.5 3.5h6l3.5 3.5v9.5a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <strong>{document.insurer}</strong>
      <span>{document.product} · {docType}</span>
    </div>
  );
}

// The sections `[1]`, `[2]`… in the answer text stand for, in order.
function Citations({ citations, citationPrefix }: { citations: string[]; citationPrefix: string }) {
  return (
    <div className="citations">
      <h3>Cited sections</h3>
      <ol>
        {citations.map((section, index) => (
          <li id={`${citationPrefix}-${index + 1}`} key={`${section}-${index}`}>
            <span className="citation-num">[{index + 1}]</span>
            <span>{section}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

// The actual policy wording each citation rests on, folded away to keep the chat calm.
function Sources({ sources, defaultOpen }: { sources: AnswerResponse['sources']; defaultOpen: boolean }) {
  return (
    <details className="sources policy-sources" open={defaultOpen || undefined}>
      <summary className="policy-sources-title">
        <span>View policy wording</span>
        <span className="sources-count">{sources.length} {sources.length === 1 ? 'excerpt' : 'excerpts'}</span>
      </summary>
      <div className="source-list">
        {sources.map(source => (
          <details key={source.id} className="source-item">
            <summary className="policy-section-heading">
              <svg className="source-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M5.5 3.5h6l3.5 3.5v9.5a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                <path d="M11.5 3.5V7H15" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
              </svg>
              <span className="source-heading-text">
                <strong>{source.sourceFilename ?? source.section ?? 'Policy document'}</strong>
                <small>
                  {source.documentType?.replaceAll('_', ' ').toLowerCase() ?? 'policy evidence'}
                  {source.page !== undefined
                    ? ` · page ${source.page}${source.pageEnd && source.pageEnd !== source.page ? `–${source.pageEnd}` : ''}`
                    : ''}
                  {source.section && source.sourceFilename ? ` · ${source.section}` : ''}
                </small>
              </span>
              <svg className="source-chevron" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M4.5 6.5 8 10l3.5-3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </summary>
            <p>{source.content}</p>
          </details>
        ))}
      </div>
    </details>
  );
}

// How the audit concluded: reassurance for a pass, honesty otherwise.
function AuditNote({
  verdict,
  confidence,
  revisions,
}: {
  verdict: 'pass' | 'revise' | 'reject' | null;
  confidence: number;
  revisions: number;
}) {
  if (verdict !== 'pass' || confidence === 0) return null;
  return (
    <p className="audit-note">
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M3.5 8.5 6.5 11.5 12.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>
        Verified against policy text · {Math.round(confidence * 100)}% confidence
        {revisions > 0 ? ` (${revisions} revision${revisions > 1 ? 's' : ''})` : ''}
      </span>
    </p>
  );
}
