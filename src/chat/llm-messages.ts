import { LLM_CONTEXT_MESSAGES, SYSTEM_PROMPT } from '@/constants/prompt';

export type LlmHistoryMessage = {
  role: 'user' | 'assistant';
  content: string;
  error?: string;
};

export type LlmChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

/** Keeps the system prompt plus the latest successful turns that fit in the on-device context. */
export function toLlmMessages(history: readonly LlmHistoryMessage[]): LlmChatMessage[] {
  const recent = history
    .filter((message) => !message.error && message.content.trim().length > 0)
    .slice(-LLM_CONTEXT_MESSAGES);

  return [
    { role: 'system', content: SYSTEM_PROMPT },
    ...recent.map((message) => ({ role: message.role, content: message.content })),
  ];
}
