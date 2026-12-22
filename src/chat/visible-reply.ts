/** Drops model reasoning tags so the transcript only shows the user-facing reply. */
export function visibleReply(text: string): string {
  const withoutClosed = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
  const open = withoutClosed.search(/<think>/i);
  return open === -1 ? withoutClosed : withoutClosed.slice(0, open);
}
