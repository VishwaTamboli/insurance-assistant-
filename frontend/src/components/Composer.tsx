import { useEffect, useRef, useState } from 'react';

// The question box. Enter sends, Shift+Enter inserts a newline, and sending is disabled
// while a request is running (also guarded in the hook, so both layers agree).
interface Props {
  disabled: boolean;
  onSubmit: (question: string) => void;
  placeholder?: string;
}

export function Composer({
  disabled,
  onSubmit,
  placeholder = 'Ask about cover, waiting periods, exclusions or pre-authorisation…',
}: Props) {
  const [draft, setDraft] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const allows = !disabled && draft.trim().length > 0;

  // Auto-resize textarea height up to CSS max-height.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 152)}px`;
  }, [draft]);

  function submit(event?: React.FormEvent) {
    event?.preventDefault();
    if (!allows) return;
    onSubmit(draft);
    setDraft('');
  }

  return (
    <form onSubmit={submit} className="composer">
      <textarea
        ref={textareaRef}
        value={draft}
        onChange={event => setDraft(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
        }}
        rows={1}
        placeholder={placeholder}
        aria-label="Your insurance question"
        className="composer-input"
      />
      <button type="submit" disabled={!allows} className="send-button" aria-label={disabled ? 'Checking policy' : 'Send question'}>
        {disabled ? (
          <span className="send-spinner" aria-hidden="true" />
        ) : (
          <svg className="send-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M10 15.5V4.5M10 4.5 5.5 9M10 4.5 14.5 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        <span className="send-label">{disabled ? 'Checking…' : 'Ask'}</span>
      </button>
    </form>
  );
}
