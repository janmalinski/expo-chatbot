/**
 * GPT-6.2 Sol is the current production model for everyday enterprise chat:
 * strong enough for real answers, priced for an app that runs all day.
 * The server reads `CHAT_MODEL` when a deployment needs a different id.
 */
export const CHAT_MODEL = 'gpt-6.2-sol';

export const CHAT_MODEL_LABEL = 'GPT-6.2 Sol';

/** Turns sent to the model. The transcript on disk keeps the rest. */
export const LLM_CONTEXT_MESSAGES = 24;

export const LLM_MAX_MESSAGE_CHARS = 16_000;
