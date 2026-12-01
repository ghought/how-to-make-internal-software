// Minimal OpenRouter client. Chat Completions API:
//   POST https://openrouter.ai/api/v1/chat/completions
// Errors can arrive as non-2xx responses or as an "error" inside a 200 body, so both are checked.

export class AiError extends Error {
  constructor(
    message: string,
    public kind: 'not_configured' | 'timeout' | 'rate_limited' | 'upstream' | 'invalid_response',
    public status = 502,
  ) {
    super(message);
  }
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export function aiConfig() {
  return {
    key: process.env.OPENROUTER_API_KEY?.trim() || '',
    model: process.env.OPENROUTER_MODEL?.trim() || 'anthropic/claude-sonnet-5.5',
    siteUrl: process.env.OPENROUTER_SITE_URL?.trim() || '',
  };
}

export async function chatJson(opts: {
  messages: ChatMessage[];
  schemaName: string;
  schema: Record<string, unknown>;
  maxTokens: number;
  timeoutMs?: number;
}): Promise<unknown> {
  const { key, model, siteUrl } = aiConfig();
  if (!key) throw new AiError('Live AI is not configured on this server.', 'not_configured', 503);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 25000);
  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    'X-OpenRouter-Title': 'How to Make Internal Software',
  };
  if (siteUrl) headers['HTTP-Referer'] = siteUrl;

  let res: Response;
  try {
    res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages: opts.messages,
        // max_tokens (not max_completion_tokens) and no temperature: current Claude models on
        // OpenRouter reject temperature, and require_parameters would otherwise filter out
        // every provider that lacks a parameter we send.
        max_tokens: opts.maxTokens,
        response_format: {
          type: 'json_schema',
          json_schema: { name: opts.schemaName, strict: false, schema: opts.schema },
        },
        provider: { require_parameters: true },
      }),
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new AiError('The AI request took too long.', 'timeout', 504);
    throw new AiError('Could not reach the AI service.', 'upstream');
  } finally {
    clearTimeout(timer);
  }

  let body: any;
  try {
    body = await res.json();
  } catch {
    throw new AiError('The AI service sent a response that was not JSON.', 'invalid_response');
  }
  const err = body?.error ?? body?.choices?.[0]?.error;
  if (!res.ok || err) {
    console.error(`OpenRouter error (${res.status}): ${String(err?.message ?? 'unknown').slice(0, 300)}`);
    const status = res.ok ? Number(err?.code) || 502 : res.status;
    if (status === 429) throw new AiError('The AI service is rate limiting requests. Try again in a minute.', 'rate_limited', 429);
    if (status === 408 || status === 504 || status === 524) throw new AiError('The AI request timed out.', 'timeout', 504);
    throw new AiError(`The AI service returned an error (${status}).`, 'upstream');
  }
  const choice = body?.choices?.[0];
  const content: unknown = choice?.message?.content;
  if (choice?.finish_reason === 'length') throw new AiError('The AI response was cut off.', 'invalid_response');
  if (typeof content !== 'string' || !content.trim()) throw new AiError('The AI returned an empty response.', 'invalid_response');
  return parseJsonLoose(content);
}

export function parseJsonLoose(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        /* fall through */
      }
    }
    throw new AiError('The AI response was not valid JSON.', 'invalid_response');
  }
}
