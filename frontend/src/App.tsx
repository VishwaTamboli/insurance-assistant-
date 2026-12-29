import { useEffect, useRef, useState } from 'react';
import { useChat } from './hooks/useChat';
import type { ProductDocumentSelector } from './api/types';
import { Composer } from './components/Composer';
import { CostEstimator } from './components/CostEstimator';
import { APPROVED_DOCUMENTS, DocumentPicker } from './components/DocumentPicker';
import { TurnView } from './components/TurnView';
import type { EstimatorTab } from './utils/costEstimator';

type ActiveView = 'chat' | 'compare' | 'estimator' | 'guides';

const SUGGESTIONS = [
  {
    tag: 'Coverage',
    prompt: 'What does my health insurance cover?',
    hint: 'Hospitalisation, daycare & core benefits',
  },
  {
    tag: 'Waiting periods',
    prompt: 'What are the waiting periods?',
    hint: 'Initial, pre-existing disease & specific waits',
  },
  {
    tag: 'Exclusions',
    prompt: 'What expenses are excluded?',
    hint: 'Non-payable items & permanent exclusions',
  },
  {
    tag: 'Comparison',
    prompt: 'Compare the available policy wordings',
    hint: 'Side-by-side differences across insurers',
  },
];

const COMPARISON_PRESETS = [
  {
    title: 'Full Plan Comparison',
    description: 'Compare benefits, waiting periods, exclusions, co-payment and sub-limits across all approved policies.',
    prompt: 'Which plans should I consider based on their benefits, waiting periods, exclusions, co-payment and sub-limits?',
  },
  {
    title: 'Waiting Periods',
    description: 'See how initial, pre-existing disease (PED), and maternity waiting periods differ between insurers.',
    prompt: 'Compare the initial, pre-existing disease, and maternity waiting periods across the available policy wordings.',
  },
  {
    title: 'Claim & Pre-authorisation',
    description: 'Compare cashless pre-authorisation timelines and reimbursement claim document requirements.',
    prompt: 'Compare pre-authorisation and reimbursement claim requirements across the available policies.',
  },
  {
    title: 'Key Exclusions',
    description: 'Understand major exclusions and cost-sharing rules across the approved policy documents.',
    prompt: 'Compare the key exclusions and co-payment clauses across the available policy wordings.',
  },
];

const INSURANCE_GLOSSARY = [
  {
    term: 'Waiting Period',
    definition: 'The initial duration after policy inception during which certain conditions or treatments are not yet covered.',
  },
  {
    term: 'Pre-Existing Disease (PED)',
    definition: 'Any condition, ailment, or injury diagnosed or treated within the defined look-back period before the policy started.',
  },
  {
    term: 'Co-payment',
    definition: 'A fixed percentage of an admissible claim that the policyholder pays out of pocket while the insurer pays the rest.',
  },
  {
    term: 'Pre-authorisation',
    definition: 'Prior approval requested from the insurer or TPA before planned hospitalisation to enable cashless treatment.',
  },
  {
    term: 'Customer Information Sheet (CIS)',
    definition: 'A standardized summary highlighting key policy features, limits, waiting periods, and exclusions alongside the full wording.',
  },
  {
    term: 'Sub-limit',
    definition: 'A cap on how much the policy pays for a specific expense category (such as room rent or specific procedures) within the sum insured.',
  },
];

export function App() {
  const { turns, send, pending, cancel, reset } = useChat();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>('chat');
  const [estimatorTab, setEstimatorTab] = useState<EstimatorTab>('premium');
  const [selectedDoc, setSelectedDoc] = useState<ProductDocumentSelector | undefined>(undefined);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [expandSources, setExpandSources] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  // Warm up the hosted backend on initial page load so cold starts begin early.
  useEffect(() => {
    void fetch('/api/health').catch(() => {});
  }, []);

  useEffect(() => {
    if (activeView === 'chat' && turns.length > 0) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [turns, activeView]);

  function handleAsk(question: string, overrideDoc?: ProductDocumentSelector | null) {
    const docToUse = overrideDoc === null ? undefined : (overrideDoc ?? selectedDoc);
    if (overrideDoc === null) setSelectedDoc(undefined);
    else if (overrideDoc !== undefined) setSelectedDoc(overrideDoc);
    setActiveView('chat');
    setMenuOpen(false);
    void send(question, docToUse ? { document: docToUse } : {});
  }

  function handleNewChat() {
    if (pending) return;
    reset();
    setActiveView('chat');
    setMenuOpen(false);
  }

  function handleSelectHistory(turnId: number) {
    setActiveView('chat');
    setMenuOpen(false);
    requestAnimationFrame(() => {
      document.getElementById(`turn-${turnId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function handleOpenEstimator(tab: EstimatorTab) {
    setEstimatorTab(tab);
    setActiveView('estimator');
    setMenuOpen(false);
  }

  const activeDocLabel = selectedDoc?.sourceFilename
    ? APPROVED_DOCUMENTS.find(d => d.filename === selectedDoc.sourceFilename)?.shortLabel ?? selectedDoc.sourceFilename
    : 'All 7 approved policies';

  return (
    <div className="app-shell">
      <div className={`sidebar-scrim ${menuOpen ? 'visible' : ''}`} onClick={() => setMenuOpen(false)} />

      <aside className={`sidebar ${menuOpen ? 'mobile-open' : ''}`} aria-label="Sidebar">
        <div className="brand-lockup">
          <img className="brand-logo" src="/policybridge-logo.svg" alt="" />
          <div>
            <strong>PolicyBridge</strong>
            <span>AI Insurance Assistant</span>
          </div>
          <button
            className="mobile-close-button"
            type="button"
            onClick={() => setMenuOpen(false)}
            aria-label="Close navigation"
          >
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M5.5 5.5 14.5 14.5M14.5 5.5 5.5 14.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <button type="button" className="new-chat-button" onClick={handleNewChat} disabled={pending}>
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M10 4.5v11M4.5 10h11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span>New conversation</span>
        </button>

        <nav className="primary-nav" aria-label="Main navigation">
          <button
            className={`nav-item ${activeView === 'chat' ? 'active' : ''}`}
            type="button"
            onClick={() => { setActiveView('chat'); setMenuOpen(false); }}
          >
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M4 10.5 10 5l6 5.5M5.5 9.5V16h3.5v-3.5h2V16h3.5V9.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>Assistant</span>
          </button>
          <button
            className={`nav-item ${activeView === 'compare' ? 'active' : ''}`}
            type="button"
            onClick={() => { setActiveView('compare'); setMenuOpen(false); }}
          >
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M4.5 7h11m0 0-3-3m3 3-3 3M15.5 13h-11m0 0 3-3m-3 3 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>Compare Policies</span>
          </button>
          <button
            className={`nav-item ${activeView === 'estimator' ? 'active' : ''}`}
            type="button"
            onClick={() => handleOpenEstimator('premium')}
          >
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <rect x="4" y="3" width="12" height="14" rx="2" stroke="currentColor" strokeWidth="1.5" />
              <path d="M7 6.5h6M7 10h2M11 10h2M7 13h2M11 13h2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span>Cost Estimator</span>
          </button>
          <button
            className={`nav-item ${activeView === 'guides' ? 'active' : ''}`}
            type="button"
            onClick={() => { setActiveView('guides'); setMenuOpen(false); }}
          >
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M4.5 4.5h4.5a2 2 0 0 1 2 2v9a1.5 1.5 0 0 0-1.5-1.5h-5v-9.5ZM15.5 4.5H11a2 2 0 0 0-2 2v9a1.5 1.5 0 0 1 1.5-1.5h5v-9.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
            <span>Policy Library</span>
          </button>
        </nav>

        <div className="sidebar-label">
          <span>Recent questions</span>
          {turns.length > 0 && <span className="sidebar-count">{turns.length}</span>}
        </div>

        <nav className="history-list" aria-label="Conversation history">
          {turns.length === 0 ? (
            <div className="history-empty-card">
              <span className="history-empty-icon" aria-hidden="true">✦</span>
              <p>Questions you ask in this session will appear here for quick jumping.</p>
            </div>
          ) : (
            turns.map(turn => (
              <button
                type="button"
                className="history-item"
                key={turn.id}
                onClick={() => handleSelectHistory(turn.id)}
              >
                <span className={`history-dot ${turn.pending ? 'pulsing' : ''}`} aria-hidden="true" />
                <span className="history-text">{turn.question}</span>
              </button>
            ))
          )}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="settings-button"
            onClick={() => { setSettingsOpen(true); setMenuOpen(false); }}
          >
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="10" cy="10" r="2.75" stroke="currentColor" strokeWidth="1.5" />
              <path d="M10 3.25v1.5M10 15.25v1.5M3.25 10h1.5M15.25 10h1.5M5.23 5.23l1.06 1.06M13.71 13.71l1.06 1.06M14.77 5.23l-1.06 1.06M6.29 13.71l-1.06 1.06" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span>Preferences</span>
          </button>
          <div className="secure-label">
            <span className="secure-dot" />
            <span>Verified against policy wording</span>
          </div>
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu-button"
              type="button"
              aria-label="Open navigation"
              onClick={() => setMenuOpen(true)}
            >
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M3.5 5.5h13M3.5 10h13M3.5 14.5h13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
            <div className="mobile-brand">
              <img className="brand-logo small" src="/policybridge-logo.svg" alt="" />
              <strong>PolicyBridge</strong>
            </div>
            <div className="topbar-title">
              <span className="eyebrow">
                {activeView === 'compare'
                  ? 'SIDE-BY-SIDE ANALYSIS'
                  : activeView === 'estimator'
                    ? 'COST & CLAIM CALCULATOR'
                    : activeView === 'guides'
                      ? 'APPROVED DOCUMENTS & GLOSSARY'
                      : 'POLICY-GROUNDED ASSISTANT'}
              </span>
              <h1>
                {activeView === 'compare'
                  ? 'Compare Policy Wordings'
                  : activeView === 'estimator'
                    ? 'Premium & Claim Cost Estimator'
                    : activeView === 'guides'
                      ? 'Policy Library & Guides'
                      : 'Health Insurance Assistant'}
              </h1>
            </div>
          </div>

          <div className="topbar-controls">
            <DocumentPicker value={selectedDoc} onChange={setSelectedDoc} />
          </div>
        </header>

        <main className="conversation" aria-live="polite">
          {activeView === 'compare' && (
            <div className="feature-view">
              <div className="feature-hero">
                <div className="feature-badge">Cross-Document Comparison</div>
                <h2>Compare coverage across insurers</h2>
                <p>
                  Run a structured comparison across all approved policy wordings and customer information sheets.
                  Every point is audited against the retrieved text before it is shown.
                </p>
              </div>
              <div className="preset-grid">
                {COMPARISON_PRESETS.map(preset => (
                  <button
                    key={preset.title}
                    type="button"
                    className="preset-card"
                    disabled={pending}
                    onClick={() => handleAsk(preset.prompt, null)}
                  >
                    <div className="preset-card-top">
                      <strong>{preset.title}</strong>
                      <span className="preset-arrow" aria-hidden="true">→</span>
                    </div>
                    <p>{preset.description}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeView === 'estimator' && (
            <CostEstimator
              activeTab={estimatorTab}
              onTabChange={setEstimatorTab}
              onVerifyInChat={(question, document) => handleAsk(question, document)}
              pending={pending}
            />
          )}

          {activeView === 'guides' && (
            <div className="feature-view">
              <div className="feature-hero">
                <div className="feature-badge">7 Approved Sources</div>
                <h2>Policy Library & Insurance Glossary</h2>
                <p>
                  Select any approved document below to scope your questions directly to that insurer's policy wording or Customer Information Sheet.
                </p>
              </div>

              <div className="library-section">
                <h3 className="section-subhead">Approved policy documents</h3>
                <div className="doc-grid">
                  {APPROVED_DOCUMENTS.map(doc => {
                    const isSelected = selectedDoc?.sourceFilename === doc.filename;
                    return (
                      <div key={doc.filename} className={`doc-card ${isSelected ? 'selected' : ''}`}>
                        <div className="doc-card-head">
                          <span className={`doc-type-pill ${doc.type === 'CUSTOMER_INFORMATION_SHEET' ? 'cis' : 'wording'}`}>
                            {doc.typeLabel}
                          </span>
                          <span className="doc-filename">{doc.filename}</span>
                        </div>
                        <strong>{doc.insurer}</strong>
                        <div className="doc-card-actions">
                          <button
                            type="button"
                            className="doc-action-btn"
                            onClick={() => {
                              setSelectedDoc({ sourceFilename: doc.filename, documentType: doc.type });
                              setActiveView('chat');
                            }}
                          >
                            {isSelected ? 'Currently scoped' : 'Scope to this PDF'}
                          </button>
                          <button
                            type="button"
                            className="doc-action-link"
                            disabled={pending}
                            onClick={() =>
                              handleAsk(`Summarise the key benefits, waiting periods, and exclusions in ${doc.insurer}.`, {
                                sourceFilename: doc.filename,
                                documentType: doc.type,
                              })
                            }
                          >
                            Quick summary →
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="library-section">
                <h3 className="section-subhead">Common health insurance terms</h3>
                <div className="glossary-grid">
                  {INSURANCE_GLOSSARY.map(item => (
                    <div key={item.term} className="glossary-card">
                      <strong>{item.term}</strong>
                      <p>{item.definition}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeView === 'chat' && (
            <>
              {turns.length === 0 && (
                <div className="welcome-state">
                  <div className="welcome-icon" aria-hidden="true">
                    <img src="/policybridge-logo.svg" alt="" />
                  </div>
                  <p className="eyebrow">YOUR POLICY, MADE CLEAR</p>
                  <h2>Ask anything about your health insurance</h2>
                  <p className="welcome-copy">
                    Get clear, citation-backed answers verified directly against approved policy wordings and Customer Information Sheets.
                  </p>

                  <div className="suggestion-grid">
                    {SUGGESTIONS.map(item => (
                      <button
                        type="button"
                        key={item.prompt}
                        className="suggestion-card"
                        onClick={() => handleAsk(item.prompt)}
                      >
                        <span className="suggestion-tag">{item.tag}</span>
                        <strong>{item.prompt}</strong>
                        <div className="suggestion-footer">
                          <small>{item.hint}</small>
                          <span className="suggestion-arrow" aria-hidden="true">→</span>
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="trust-note">
                    <span className="secure-dot" />
                    <span>Every claim is quote-checked and audited against retrieved policy excerpts before it reaches you.</span>
                  </div>
                </div>
              )}

              {turns.map(turn => (
                <div id={`turn-${turn.id}`} key={turn.id}>
                  <TurnView
                    turn={turn}
                    onCancel={cancel}
                    expandSourcesByDefault={expandSources}
                    onOpenEstimator={handleOpenEstimator}
                  />
                </div>
              ))}
              <div ref={endRef} />
            </>
          )}
        </main>

        <div className="composer-dock">
          <div className="composer-meta-row">
            <span className="scope-indicator">
              <span className="scope-dot" aria-hidden="true" />
              Searching: <strong>{activeDocLabel}</strong>
            </span>
            {selectedDoc && (
              <button
                type="button"
                className="clear-scope-btn"
                onClick={() => setSelectedDoc(undefined)}
              >
                Reset to all
              </button>
            )}
          </div>
          <Composer
            disabled={pending}
            placeholder={
              activeView === 'compare'
                ? 'Ask which policies compare best for your needs…'
                : selectedDoc?.sourceFilename
                  ? `Ask a question about ${activeDocLabel}…`
                  : 'Ask about coverage, waiting periods, exclusions or pre-authorisation…'
            }
            onSubmit={question => handleAsk(question)}
          />
          <p className="composer-hint">
            Enter to send · Shift + Enter for new line · Always confirm critical claim decisions with your policy schedule.
          </p>
        </div>
      </section>

      {settingsOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={() => setSettingsOpen(false)}>
          <div className="modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2 id="settings-title">Preferences</h2>
              <button type="button" className="modal-close" onClick={() => setSettingsOpen(false)} aria-label="Close preferences">
                ×
              </button>
            </div>
            <div className="modal-body">
              <label className="setting-toggle">
                <div>
                  <strong>Expand policy wording excerpts automatically</strong>
                  <p>Automatically open the retrieved policy text panel under each verified answer.</p>
                </div>
                <input
                  type="checkbox"
                  checked={expandSources}
                  onChange={e => setExpandSources(e.target.checked)}
                />
              </label>

              <div className="setting-info-box">
                <strong>Active search scope</strong>
                <p>{activeDocLabel}. You can change this anytime from the Scope dropdown in the top bar.</p>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="modal-primary-btn" onClick={() => setSettingsOpen(false)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
