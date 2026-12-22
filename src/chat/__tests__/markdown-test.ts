import { parseInlineMarkdown, parseMarkdown } from '@/chat/markdown';

describe('parseMarkdown', () => {
  test('splits bold spans out of a sentence', () => {
    expect(parseInlineMarkdown('See **Ostrów Tumski** today.')).toEqual([
      { text: 'See ' },
      { text: 'Ostrów Tumski', bold: true },
      { text: ' today.' },
    ]);
  });

  test('turns dashed lines into list items and keeps surrounding paragraphs', () => {
    expect(parseMarkdown('Start here.\n- **Park Cytadela** — a large park\nFinish by the river.')).toEqual([
      { type: 'paragraph', spans: [{ text: 'Start here.' }] },
      {
        type: 'listItem',
        spans: [
          { text: 'Park Cytadela', bold: true },
          { text: ' — a large park' },
        ],
      },
      { type: 'paragraph', spans: [{ text: 'Finish by the river.' }] },
    ]);
  });
});
