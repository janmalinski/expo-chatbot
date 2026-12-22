import { File, Paths } from 'expo-file-system';

const FILE_NAME = 'chat-history.json';

export type StoredChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
};

function isStoredChatMessage(value: unknown): value is StoredChatMessage {
  if (typeof value !== 'object' || value === null) return false;
  const message = value as StoredChatMessage;
  return (
    typeof message.id === 'string' &&
    (message.role === 'user' || message.role === 'assistant') &&
    typeof message.content === 'string'
  );
}

function persistable(messages: readonly StoredChatMessage[]): StoredChatMessage[] {
  return messages.filter((message) => message.content.trim().length > 0);
}

function historyFile() {
  return new File(Paths.document, FILE_NAME);
}

function parseArrayHistory(raw: string): StoredChatMessage[] {
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter(isStoredChatMessage).filter((message) => message.content.trim().length > 0);
  } catch {
    return [];
  }
}

function parseNdjsonHistory(raw: string): StoredChatMessage[] {
  const messages: StoredChatMessage[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (isStoredChatMessage(parsed) && parsed.content.trim().length > 0) {
        messages.push(parsed);
      }
    } catch {
      // Skip a corrupt line instead of dropping the rest of the log.
    }
  }
  return messages;
}

/** Parses either the current NDJSON log or the older JSON-array transcript. */
export function parseChatHistory(raw: string): StoredChatMessage[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) return parseArrayHistory(trimmed);
  return parseNdjsonHistory(raw);
}

function toNdjson(messages: readonly StoredChatMessage[]): string {
  const lines = persistable(messages).map((message) => JSON.stringify(message));
  return lines.length > 0 ? `${lines.join('\n')}\n` : '';
}

async function writeNdjson(messages: readonly StoredChatMessage[]): Promise<void> {
  const file = historyFile();
  const payload = toNdjson(messages);
  if (!payload) {
    if (file.exists) file.delete();
    return;
  }
  if (file.exists) file.delete();
  file.create();
  await file.write(payload);
}

export async function loadChatHistory(): Promise<StoredChatMessage[]> {
  try {
    const file = historyFile();
    if (!file.exists) return [];

    const raw = await file.text();
    const messages = parseChatHistory(raw);
    if (raw.trim().startsWith('[')) {
      await writeNdjson(messages);
    }
    return messages;
  } catch {
    return [];
  }
}

/** Appends newly completed messages without rewriting the full history file. */
export async function appendChatMessages(messages: readonly StoredChatMessage[]): Promise<void> {
  const fresh = persistable(messages);
  if (fresh.length === 0) return;

  try {
    const file = historyFile();
    if (!file.exists) {
      file.create();
    }
    await file.write(toNdjson(fresh), { append: true });
  } catch (error) {
    console.warn('Failed to append chat history', error);
  }
}

export async function clearChatHistory(): Promise<void> {
  try {
    const file = historyFile();
    if (file.exists) {
      file.delete();
    }
  } catch (error) {
    console.warn('Failed to clear chat history', error);
  }
}
