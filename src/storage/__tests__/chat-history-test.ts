import { parseChatHistory } from '@/storage/chat-history';

describe('parseChatHistory', () => {
  test('reads the current NDJSON log and skips a corrupt line', () => {
    const raw = [
      '{"id":"u-1","role":"user","content":"Hi"}',
      'not-json',
      '{"id":"a-1","role":"assistant","content":"Hello"}',
      '{"id":"a-2","role":"assistant","content":"   "}',
    ].join('\n');

    expect(parseChatHistory(raw)).toEqual([
      { id: 'u-1', role: 'user', content: 'Hi' },
      { id: 'a-1', role: 'assistant', content: 'Hello' },
    ]);
  });

  test('reads the older JSON-array transcript', () => {
    const raw = JSON.stringify([
      { id: 'u-1', role: 'user', content: 'Hi' },
      { id: 'bad', role: 'system', content: 'nope' },
      { id: 'a-1', role: 'assistant', content: 'Hello' },
    ]);

    expect(parseChatHistory(raw)).toEqual([
      { id: 'u-1', role: 'user', content: 'Hi' },
      { id: 'a-1', role: 'assistant', content: 'Hello' },
    ]);
  });
});
