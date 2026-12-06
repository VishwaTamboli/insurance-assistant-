import { useEffect, useRef, useState } from 'react';
import { useChat } from './hooks/useChat';
import { Composer } from './components/Composer';
import { TurnView } from './components/TurnView';

// The chat page: policy picker in the header, the conversation, and a fixed composer.
// Members have one standing plan and country (like their account profile), so those live
// outside the conversation as header state, not message features.

export function App() {
  const { turns, send, pending, cancel, reset } = useChat();
  const [menuOpen, setMenuOpen] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  // Keep the newest turn in view as the conversation grows.
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns]);

  const suggestions = [
    'What does my health insurance cover?', 'What are the waiting periods?',
    'What expenses are excluded?', 'Compare the available policy wordings',
  ];

  return (
    <div className="app-shell">
      <button className="mobile-menu-button" type="button" aria-label="Open navigation" onClick={() => setMenuOpen(true)}>☰</button>
      <div className={`sidebar-scrim ${menuOpen ? 'visible' : ''}`} onClick={() => setMenuOpen(false)} />
      <aside className={`sidebar ${menuOpen ? 'mobile-open' : ''}`}>
        <div className="brand-lockup">
          <img className="brand-logo" src="/policybridge-logo.svg" alt="" />
          <div><strong>PolicyBridge</strong><span>Your AI-powered insurance companion.</span></div>
        </div>
        <button className="mobile-close-button" type="button" onClick={() => setMenuOpen(false)} aria-label="Close navigation">×</button>
        <button type="button" className="new-chat-button" onClick={reset} disabled={pending}>
          <span className="new-chat-icon" aria-hidden="true">＋</span> New chat
        </button>
        <nav className="primary-nav" aria-label="Main navigation">
          <button className="nav-item active" type="button"><span>⌂</span> Dashboard</button>
          <button className="nav-item" type="button" onClick={reset}><span>＋</span> New Chat</button>
          <button className={`nav-item ${compareMode ? 'selected' : ''}`} type="button" onClick={() => { setCompareMode(true); setMenuOpen(false); }}><span>⇄</span> Compare Policies</button>
          <button className="nav-item" type="button"><span>▤</span> Insurance Guides</button>
        </nav>
        <div className="sidebar-label"><span>Recent conversations</span><span className="sidebar-count">{turns.length || ''}</span></div>
        <nav className="history-list" aria-label="Conversation history">
          {turns.length === 0 ? <div className="history-empty-card"><span className="history-empty-icon">✦</span><p>Your recent chats will appear here.</p></div> : turns.map(turn => (
            <button type="button" className="history-item" key={turn.id} onClick={() => document.getElementById(`turn-${turn.id}`)?.scrollIntoView({ behavior: 'smooth' })}>
              <span className="history-dot" aria-hidden="true" />
              <span>{turn.question}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-footer"><button type="button" className="settings-button"><span aria-hidden="true">⚙</span> Settings</button><span className="secure-label"><span className="secure-dot" /> Policy-grounded answers</span></div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="mobile-brand"><img className="brand-logo small" src="/policybridge-logo.svg" alt="" /><strong>PolicyBridge</strong></div>
          <div className="topbar-title"><span className="eyebrow">INSURANCE COMPANION</span><h1>Your Personal Insurance Assistant</h1></div>
        </header>

        <main className="conversation" aria-live="polite">
          {turns.length === 0 && (
            <div className="welcome-state">
              <div className="welcome-icon" aria-hidden="true">✦</div>
              <p className="eyebrow">YOUR POLICY, MADE CLEAR</p>
              <h2>Your Personal Insurance Assistant</h2>
              <p className="welcome-copy">Ask questions about your health insurance and get clear answers grounded in the approved policy documents.</p>
              <div className="suggestion-grid">
                {suggestions.map(suggestion => <button type="button" key={suggestion} onClick={() => void send(suggestion, {})}>{suggestion}<span aria-hidden="true">→</span></button>)}
              </div>
              {compareMode && <div className="comparison-panel"><div className="comparison-icon">⇄</div><div><strong>Compare policy wordings</strong><p>Ask PolicyBridge to compare the approved insurance documents using the same policy-grounded workflow.</p><button type="button" onClick={() => void send('Which plans should I consider based on their benefits, waiting periods, exclusions, co-payment and sub-limits?', {})}>Start comparison</button></div></div>}
              <div className="trust-note"><span className="secure-dot" /> Answers are checked against your policy before they reach you.</div>
            </div>
          )}
          {turns.map(turn => <div id={`turn-${turn.id}`} key={turn.id}><TurnView turn={turn} onCancel={cancel} /></div>)}
          <div ref={endRef} />
        </main>

        <div className="composer-dock">
          <Composer disabled={pending} placeholder={compareMode ? 'Ask which policies compare best for your needs…' : undefined} onSubmit={question => void send(question, {})} />
          <p className="composer-hint">AI can make mistakes. Check your policy documents for important decisions.</p>
        </div>
      </section>
    </div>
  );
}
