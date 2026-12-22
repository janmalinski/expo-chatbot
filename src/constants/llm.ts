import { models } from 'react-native-executorch';

export { LLM_CONTEXT_MESSAGES, SYSTEM_PROMPT } from '@/constants/prompt';

/**
 * Largest Llama in the react-native-executorch registry.
 *
 * Llama 3.2 3B is the instruction-tuned multilingual chat model. `.DEFAULT`
 * picks MLX on Apple silicon and XNNPACK on Android.
 */
export const CHAT_MODEL = models.llm.LLAMA3_2_3B.DEFAULT;

export const CHAT_MODEL_LABEL = 'Llama 3.2 3B';
