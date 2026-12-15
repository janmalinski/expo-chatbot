import { LLM_CONTEXT_MESSAGES, LLM_MAX_MESSAGE_CHARS } from '@/constants/llm';

export type ChatRole = 'user' | 'assistant';

export type ChatTurn = {
  role: ChatRole;
  content: string;
};

export function recentTurns(turns: readonly ChatTurn[]): ChatTurn[] {
  return turns
    .filter((turn) => turn.content.trim().length > 0)
    .slice(-LLM_CONTEXT_MESSAGES)
    .map((turn) => ({ role: turn.role, content: turn.content.trim() }));
}

/**
 * Accepts the client payload and rejects anything that is not a short
 * user/assistant transcript ending in a user turn.
 */
export function parseClientMessages(body: unknown): ChatTurn[] | null {
  if (typeof body !== 'object' || body === null) return null;
  const messages = (body as { messages?: unknown }).messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > LLM_CONTEXT_MESSAGES) {
    return null;
  }

  const turns: ChatTurn[] = [];
  for (const item of messages) {
    if (typeof item !== 'object' || item === null) return null;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') return null;
    const trimmed = content.trim();
    if (!trimmed || trimmed.length > LLM_MAX_MESSAGE_CHARS) return null;
    turns.push({ role, content: trimmed });
  }

  if (turns[turns.length - 1]?.role !== 'user') return null;
  return turns;
}
