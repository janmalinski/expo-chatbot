import { parseClientMessages } from '@/llm/messages';
import { ChatUpstreamError, openChatStream } from '@/server/complete-chat';

function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('Request body must be JSON.', 400);
  }

  const messages = parseClientMessages(body);
  if (!messages) {
    return jsonError('Expected a short transcript that ends with a user message.', 400);
  }

  try {
    const stream = await openChatStream(messages, request.signal);
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (error) {
    if (error instanceof ChatUpstreamError) return jsonError(error.message, error.status);
    throw error;
  }
}
