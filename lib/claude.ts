import { z } from 'zod';
import { topics, type AiReply } from './inbox.ts';

/** Claude calls for the WhatsApp inbox and the content studio. Server only. No tools, no retries: any problem throws and the owner decides. */
const env = (name: string) => process.env[name]?.trim() ?? '';
export const aiConfigured = () => Boolean(env('ANTHROPIC_API_KEY'));

const replySchema = z.object({
  reply: z.string(),
  covered: z.boolean(),
  handoff: z.boolean(),
  topic: z.enum(topics),
  reason: z.string(),
});

const jsonSchema = {
  type: 'object',
  properties: {
    topic: { type: 'string', enum: topics },
    covered: { type: 'boolean' },
    handoff: { type: 'boolean' },
    reason: { type: 'string' },
    reply: { type: 'string' },
  },
  required: ['topic', 'covered', 'handoff', 'reason', 'reply'],
  additionalProperties: false,
};

interface AskJson<T> {
  system: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  schema: object;
  /** Checks the answer. Throws when it does not fit. */
  parse: (value: unknown) => T;
  maxTokens: number; // includes thinking, which is always on
  timeoutMs: number;
}

/** One request that must answer in the given JSON shape. A cut-off, refused or malformed answer throws. */
export async function askJson<T>(o: AskJson<T>): Promise<T> {
  const res = await fetch(`${env('ANTHROPIC_BASE') || 'https://api.anthropic.com'}/v1/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': env('ANTHROPIC_API_KEY'), 'anthropic-version': '2026-10-21' },
    body: JSON.stringify({
      model: env('ANTHROPIC_MODEL') || 'claude-sonnet-5-6',
      max_tokens: o.maxTokens,
      system: o.system,
      messages: o.messages,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: o.schema } },
    }),
    signal: AbortSignal.timeout(o.timeoutMs),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Claude answered ${res.status}`);
  const json = (await res.json()) as { stop_reason?: string; content?: { type: string; text?: string }[] };
  if (json.stop_reason !== 'end_turn') throw new Error(`Claude stopped: ${json.stop_reason}`);
  return o.parse(JSON.parse(json.content?.find((b) => b.type === 'text')?.text ?? ''));
}

export const askAssistant = (system: string, messages: AskJson<AiReply>['messages']): Promise<AiReply> =>
  askJson({ system, messages, schema: jsonSchema, parse: (v) => replySchema.parse(v), maxTokens: 4096, timeoutMs: 25_000 });
