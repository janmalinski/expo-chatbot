export type MarkdownSpan = {
  text: string;
  bold?: boolean;
};

export type MarkdownBlock =
  | { type: 'paragraph'; spans: MarkdownSpan[] }
  | { type: 'listItem'; spans: MarkdownSpan[] };

const BOLD = /\*\*(.+?)\*\*/g;
const LIST_ITEM = /^\s*(?:[-*]|\d+\.)\s+(.*)$/;

export function parseInlineMarkdown(text: string): MarkdownSpan[] {
  const spans: MarkdownSpan[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(BOLD)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      spans.push({ text: text.slice(lastIndex, index) });
    }
    spans.push({ text: match[1] ?? '', bold: true });
    lastIndex = index + match[0].length;
  }

  if (lastIndex < text.length) {
    spans.push({ text: text.slice(lastIndex) });
  }

  return spans.length > 0 ? spans : [{ text }];
}

/** Parses the small Markdown subset Llama typically emits: paragraphs, lists, and bold. */
export function parseMarkdown(text: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trimEnd();
    if (line.trim().length === 0) continue;

    const listMatch = line.match(LIST_ITEM);
    if (listMatch) {
      blocks.push({ type: 'listItem', spans: parseInlineMarkdown(listMatch[1] ?? '') });
      continue;
    }

    blocks.push({ type: 'paragraph', spans: parseInlineMarkdown(line) });
  }

  return blocks;
}
