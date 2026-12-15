import { CHAT_MODEL } from '@/constants/llm';
import { recentTurns, type ChatTurn } from '@/llm/messages';
import { SYSTEM_PROMPT } from '@/server/system-prompt';

const REQUEST_TIMEOUT_MS = 180_000;

export class ChatUpstreamError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ChatUpstreamError';
    this.status = status;
  }
}

function completionsUrl(): string {
  const base = (process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '');
  return `${base}/chat/completions`;
}

function modelId(): string {
  const override = process.env.CHAT_MODEL?.trim();
  return override || CHAT_MODEL;
}

function providerMessage(status: number, body: string): string {
  if (status === 401 || status === 403) return 'The model provider rejected the API key.';
  if (status === 429) return 'The model provider is rate limiting requests. Try again in a moment.';

  try {
    const parsed: unknown = JSON.parse(body);
    const message = (parsed as { error?: { message?: unknown } }).error?.message;
    if (typeof message === 'string' && message.trim()) return message.trim().slice(0, 300);
  } catch {
    // The provider returned a non-JSON body. Fall through to a generic message.
  }

  return `The model provider returned ${status}.`;
}

function textFromDelta(payload: unknown): string {
  if (typeof payload !== 'object' || payload === null) return '';
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || typeof choices[0] !== 'object' || choices[0] === null) return '';
  const delta = (choices[0] as { delta?: unknown }).delta;
  if (typeof delta !== 'object' || delta === null) return '';
  const content = (delta as { content?: unknown }).content;
  return typeof content === 'string' ? content : '';
}

function textFromProviderLine(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('data:')) return null;
  const payload = trimmed.slice(5).trim();
  if (!payload || payload === '[DONE]') return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return null;
  }

  if (typeof parsed === 'object' && parsed !== null && 'error' in parsed) {
    const message = (parsed as { error?: { message?: unknown } }).error?.message;
    throw new ChatUpstreamError(
      typeof message === 'string' && message.trim() ? message.trim().slice(0, 300) : 'The model provider failed mid-reply.',
      502,
    );
  }

  const text = textFromDelta(parsed);
  return text.length > 0 ? text : null;
}

/**
 * Opens a streaming chat completion and re-emits plain text events:
 * `data: {"text":"..."}\n\n` then `data: [DONE]\n\n`.
 */
export function openChatStream(turns: readonly ChatTurn[], signal: AbortSignal): Promise<ReadableStream<Uint8Array>> {
  return startUpstream(recentTurns(turns), signal);
}

async function startUpstream(turns: readonly ChatTurn[], requestSignal: AbortSignal): Promise<ReadableStream<Uint8Array>> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new ChatUpstreamError('Set OPENAI_API_KEY in .env and restart the dev server.', 500);
  }

  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = AbortSignal.any([requestSignal, timeout]);

  let upstream: Response;
  try {
    upstream = await fetch(completionsUrl(), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: modelId(),
        stream: true,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...turns],
      }),
      signal,
    });
  } catch (error) {
    if (requestSignal.aborted) throw new ChatUpstreamError('The request was cancelled.', 499);
    if (timeout.aborted) throw new ChatUpstreamError('The model took too long to respond.', 504);
    throw new ChatUpstreamError(error instanceof Error ? error.message : 'The model provider is unreachable.', 502);
  }

  if (!upstream.ok || !upstream.body) {
    const body = await upstream.text().catch(() => '');
    throw new ChatUpstreamError(providerMessage(upstream.status, body), upstream.status >= 500 ? 502 : upstream.status);
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let buffer = '';
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            const text = textFromProviderLine(line);
            if (!text) continue;
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text })}\n\n`));
          }
        }
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      } catch (error) {
        if (requestSignal.aborted) {
          controller.close();
          return;
        }
        const message =
          error instanceof ChatUpstreamError ? error.message : 'The reply stopped before it finished.';
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: message })}\n\n`));
        controller.close();
      } finally {
        reader.releaseLock();
      }
    },
    cancel() {
      void reader.cancel();
    },
  });
}
