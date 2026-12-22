import { toLlmMessages } from '@/chat/llm-messages';
import { LLM_CONTEXT_MESSAGES, SYSTEM_PROMPT } from '@/constants/prompt';

describe('toLlmMessages', () => {
  test('starts with the system prompt', () => {
    expect(toLlmMessages([])).toEqual([{ role: 'system', content: SYSTEM_PROMPT }]);
  });

  test('drops empty and failed turns', () => {
    const messages = toLlmMessages([
      { role: 'user', content: 'Hi' },
      { role: 'assistant', content: '   ' },
      { role: 'assistant', content: 'Hello', error: 'failed' },
      { role: 'assistant', content: 'Hello there' },
    ]);

    expect(messages).toEqual([
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: 'Hi' },
      { role: 'assistant', content: 'Hello there' },
    ]);
  });

  test('keeps only the latest context window', () => {
    const history = Array.from({ length: LLM_CONTEXT_MESSAGES + 3 }, (_, index) => ({
      role: (index % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      content: `turn-${index}`,
    }));

    const messages = toLlmMessages(history);
    expect(messages).toHaveLength(LLM_CONTEXT_MESSAGES + 1);
    expect(messages[1]?.content).toBe('turn-3');
    expect(messages.at(-1)?.content).toBe(`turn-${LLM_CONTEXT_MESSAGES + 2}`);
  });
});
