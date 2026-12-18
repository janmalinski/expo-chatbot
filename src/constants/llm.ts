import { models } from 'react-native-executorch';

/**
 * Largest Llama in the react-native-executorch registry.
 *
 * Llama 3.2 3B is the instruction-tuned multilingual chat model. `.DEFAULT`
 * picks MLX on Apple silicon and XNNPACK on Android.
 */
export const CHAT_MODEL = models.llm.LLAMA3_2_3B.DEFAULT;

export const CHAT_MODEL_LABEL = 'Llama 3.2 3B';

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
