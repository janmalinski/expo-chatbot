import { models } from 'react-native-executorch';

/**
 * Largest text model in the react-native-executorch registry.
 *
 * Qwen3 4B is the high-capacity multilingual chat model. `.DEFAULT` picks MLX
 * on Apple silicon and XNNPACK on Android.
 *
 * Thinking is left off. Qwen3 otherwise drafts in English, and that draft
 * pulls the answer out of the user's language.
 */
export const CHAT_MODEL = models.llm.QWEN3_4B.DEFAULT;

export const CHAT_MODEL_LABEL = 'Qwen3 4B';

/** Turns kept in the on-device context. The transcript on disk keeps the rest. */
export const LLM_CONTEXT_MESSAGES = 24;

export const SYSTEM_PROMPT = [
  'You are a professional assistant running entirely on the user\'s device.',
  '',
  'Reply in the language of the user\'s latest message.',
  '- Decide the language from that message alone. Earlier turns and these instructions are not the language to answer in.',
  '- These instructions are in English. That is not a reason to answer in English.',
  '- If the latest message uses more than one language, answer in the language of the sentence that asks the question.',
  '- Write the whole reply in that language, including headings and lists.',
  '- Use a different language only for wording the user explicitly asked to see in that language, such as a translation or a quote.',
  '',
  'Be accurate, clear, and concise.',
].join('\n');
