import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { ChatOpenAI } from '@langchain/openai';
import { config } from '../config.ts';

// Gemini remains the research model. The audit model uses Groq's OpenAI-compatible API
// so audit quota is independent from Gemini's research quota.
//
// The guide splits work over two tiers (a fast model for extraction, a strong one for
// auditing). Only the research path reads Gemini configuration; audit configuration is
// fixed to the Groq model below and reads GROQ_API_KEY.
export const CHAT_MODEL = process.env.CHAT_MODEL ?? 'gemini-3.5-flash-lite';
export const AUDIT_CHAT_MODEL = 'openai/gpt-oss-120b';
export const RESEARCH_MAX_OUTPUT_TOKENS = 2048;
export const AUDIT_MAX_OUTPUT_TOKENS = 1024;

function fallbackGeminiAuditModel(): string {
  const configured = process.env.AUDIT_CHAT_MODEL?.trim();
  return configured && configured.startsWith('gemini') ? configured : CHAT_MODEL;
}

export function auditModelName(): string {
  return process.env.GROQ_API_KEY?.trim() ? AUDIT_CHAT_MODEL : fallbackGeminiAuditModel();
}

// A model attempt should not hold an SSE run forever. LangGraph's node retry policy
// still gets to retry transient failures, while this bounds the time spent on any one
// provider call (and lets the client receive a useful error/progress conclusion).
export const LLM_ATTEMPT_TIMEOUT_MS = 30_000;

export function llmAttemptConfig(): { signal: AbortSignal } {
  return { signal: AbortSignal.timeout(LLM_ATTEMPT_TIMEOUT_MS) };
}

let cached: ChatGoogleGenerativeAI | null = null;
let cachedAudit: ChatOpenAI | ChatGoogleGenerativeAI | null = null;

// One shared instance (the wrapper keeps its own connection pool). Created on first use,
// so importing modules that depend on this file — including the unit tests for the pure
// helpers — never needs the API key or the network.
export function chatModel(): ChatGoogleGenerativeAI {
  if (!cached) {
    cached = new ChatGoogleGenerativeAI({
      apiKey: config.googleApiKey,
      model: CHAT_MODEL,
      temperature: 0, // the same evidence should give the same answer on a re-run
      maxOutputTokens: RESEARCH_MAX_OUTPUT_TOKENS,
    });
  }
  return cached;
}

export function auditChatModel(): ChatOpenAI | ChatGoogleGenerativeAI {
  if (!cachedAudit) {
    const groqKey = process.env.GROQ_API_KEY?.trim();
    if (groqKey) {
      cachedAudit = new ChatOpenAI({
        apiKey: groqKey,
        model: AUDIT_CHAT_MODEL,
        temperature: 0,
        maxTokens: AUDIT_MAX_OUTPUT_TOKENS,
        configuration: { baseURL: 'https://api.groq.com/openai/v1' },
      });
    } else {
      const fallbackModel = fallbackGeminiAuditModel();
      console.log(`[llm] GROQ_API_KEY not set; using Gemini (${fallbackModel}) for auditDraft`);
      cachedAudit = new ChatGoogleGenerativeAI({
        apiKey: config.googleApiKey,
        model: fallbackModel,
        temperature: 0,
        maxOutputTokens: AUDIT_MAX_OUTPUT_TOKENS,
      });
    }
  }
  return cachedAudit;
}

// Sizes only; never log prompt/output contents, keys, or member policy text.
export function logModelTiming(
  node: string,
  model: string,
  promptChars: number,
  output: unknown,
  started: number,
): void {
  const outputChars = JSON.stringify(output)?.length ?? 0;
  console.log(`[llm] node=${node} model=${model} promptChars=${promptChars} outputChars=${outputChars} elapsedMs=${Math.round(performance.now() - started)}`);
}
