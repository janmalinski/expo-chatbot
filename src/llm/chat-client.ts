import Constants from 'expo-constants';
import { fetch } from 'expo/fetch';

import { recentTurns, type ChatTurn } from '@/llm/messages';

export class ChatRequestError extends Error {
  readonly status: number | undefined;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ChatRequestError';
    this.status = status;
  }
}

function chatApiUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/$/, '');
  if (configured) return `${configured}/api/chat`;

  const hostUri = Constants.expoConfig?.hostUri?.replace(/^https?:\/\//, '');
  if (hostUri) return `http://${hostUri}/api/chat`;

  return 'http://localhost:8081/api/chat';
}

function consumeEvents(buffer: string, onData: (data: string) => void): string {
  const parts = buffer.replace(/\r\n/g, '\n').split('\n\n');
  const rest = parts.pop() ?? '';
  for (const part of parts) {
    for (const line of part.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      if (data) onData(data);
    }
  }
  return rest;
}

export async function streamChatReply(options: {
  turns: readonly ChatTurn[];
  onDelta: (delta: string) => void;
  signal: AbortSignal;
}): Promise<void> {
  const turns = recentTurns(options.turns);
  if (turns.length === 0 || turns[turns.length - 1]?.role !== 'user') {
    throw new ChatRequestError('There is no question to send.');
  }

  let response: Response;
  try {
    response = await fetch(chatApiUrl(), {
      method: 'POST',
      headers: {
        Accept: 'text/event-stream',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ messages: turns }),
      signal: options.signal,
    });
  } catch (error) {
    if (options.signal.aborted) return;
    throw new ChatRequestError(error instanceof Error ? error.message : 'Could not reach the chat server.');
  }

  if (!response.ok) {
    let message = `The chat server returned ${response.status}.`;
    try {
      const parsed: unknown = await response.json();
      const error = (parsed as { error?: unknown }).error;
      if (typeof error === 'string' && error.trim()) message = error.trim();
    } catch {
      // A non-JSON error body still surfaces the status above.
    }
    throw new ChatRequestError(message, response.status);
  }

  if (!response.body) {
    throw new ChatRequestError('The chat server did not stream a reply.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const onData = (data: string) => {
    if (data === '[DONE]') return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(data);
    } catch {
      throw new ChatRequestError('The chat server sent a reply the app could not read.');
    }
    const failure = (parsed as { error?: unknown }).error;
    if (typeof failure === 'string' && failure.trim()) {
      throw new ChatRequestError(failure.trim());
    }
    const text = (parsed as { text?: unknown }).text;
    if (typeof text === 'string' && text.length > 0) options.onDelta(text);
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      buffer = consumeEvents(buffer, onData);
    }
    buffer += decoder.decode();
    consumeEvents(`${buffer}\n\n`, onData);
  } catch (error) {
    if (options.signal.aborted) return;
    if (error instanceof ChatRequestError) throw error;
    throw new ChatRequestError(error instanceof Error ? error.message : 'The reply stopped before it finished.');
  } finally {
    void reader.cancel().catch(() => undefined);
  }
}
