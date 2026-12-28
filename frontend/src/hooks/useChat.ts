import { useCallback, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import { askStream } from '../api/stream';
import type { StageName, StreamEvent } from '../api/stream';
import type { AnswerRequest, AnswerResponse, AuditInfo, DocumentInfo, HistoryTurn, PolicyInfo } from '../api/types';

// The chat's state machine, fed by the SSE stream. One turn per question; while it runs,
// the turn accumulates the live progress trail and the resolved policy/document, and ends
// with the same AnswerResponse as POST /api/ask.

export interface StageProgress {
  stage: StageName;
  audit?: AuditInfo | null;
}

export interface ChatTurn {
  id: number;
  question: string;
  selectedDocumentFilename?: string;
  pending: boolean;
  progress: StageProgress[];
  policy: PolicyInfo | null;
  document: DocumentInfo | null;
  cancelled: boolean;
  response: AnswerResponse | null;
  error: string | null;
}

const freshTurn = {
  pending: true,
  progress: [],
  policy: null,
  document: null,
  cancelled: false,
  response: null,
  error: null,
} as const satisfies Omit<ChatTurn, 'id' | 'question' | 'selectedDocumentFilename'>;

export function useChat() {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const controllers = useRef(new Map<number, AbortController>());
  const nextId = useRef(1);
  const turnsRef = useRef<ChatTurn[]>([]);
  turnsRef.current = turns;

  const pending = turns[turns.length - 1]?.pending ?? false;

  const send = useCallback(async (question: string, input: Omit<AnswerRequest, 'question'>) => {
    const trimmed = question.trim();
    if (trimmed.length === 0) return;

    const id = nextId.current++;
    const controller = new AbortController();
    controllers.current.set(id, controller);
    const selectedDocumentFilename = input.document?.sourceFilename;

    setTurns(current => [
      ...current,
      { id, question: trimmed, selectedDocumentFilename, ...freshTurn },
    ]);

    const history = historyOf(turnsRef.current, input.planCode, input.jurisdiction, selectedDocumentFilename);

    try {
      for await (const event of askStream({ question: trimmed, history, ...input }, { signal: controller.signal })) {
        if (controller.signal.aborted) break;
        setTurns(current =>
          current.map(turn => (turn.id === id ? { ...turn, ...applyEvent(event, turn) } : turn)),
        );
      }
    } catch (error) {
      if (controller.signal.aborted) {
        setTurns(current => current.map(turn => (turn.id === id ? { ...turn, cancelled: true } : turn)));
      } else {
        const message = error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
        setTurns(current => current.map(turn => (turn.id === id ? { ...turn, error: message } : turn)));
      }
    } finally {
      setTurns(current =>
        current.map(turn => {
          if (turn.id !== id) return turn;
          const dropped = !controller.signal.aborted && !turn.response && !turn.error;
          return { ...turn, pending: false, error: dropped ? 'The connection was lost before an answer arrived.' : turn.error };
        }),
      );
      controllers.current.delete(id);
    }
  }, []);

  const cancel = useCallback(() => {
    for (const controller of controllers.current.values()) controller.abort();
  }, []);

  const reset = useCallback(() => {
    for (const controller of controllers.current.values()) controller.abort();
    controllers.current.clear();
    setTurns([]);
  }, []);

  return { turns, send, pending, cancel, reset };
}

// Previous turns, most recent last, capped at the 8 the API accepts. A turn counts only
// when it concluded with a non-refused answer under the same policy/document scope.
function historyOf(
  turns: ChatTurn[],
  planCode?: string,
  jurisdiction?: string,
  documentFilename?: string,
): HistoryTurn[] {
  return turns
    .filter(turn => turn.response
      && turn.cancelled === false
      && turn.response.status !== 'refused'
      && turn.response.policy?.planCode === planCode
      && turn.response.policy?.jurisdiction === jurisdiction
      && turn.selectedDocumentFilename === documentFilename)
    .slice(-8)
    .map(turn => ({ question: turn.question, answer: turn.response!.answer }));
}

function applyEvent(event: StreamEvent, turn: ChatTurn): Partial<ChatTurn> {
  switch (event.type) {
    case 'stage':
      return { progress: [...turn.progress, { stage: event.stage, audit: event.audit }] };
    case 'policy':
      return { policy: event.policy, document: event.document };
    case 'final':
      return { response: event.response, pending: false };
    case 'error':
      return { error: event.message, pending: false };
  }
}
