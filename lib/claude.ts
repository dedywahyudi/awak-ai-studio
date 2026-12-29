import { z } from 'zod';
import { topics, type AiReply } from './inbox.ts';

/** One Claude call for the WhatsApp inbox. Server only. No tools, no retries: any problem throws and the owner answers. */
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

export async function askAssistant(system: string, messages: { role: 'user' | 'assistant'; content: string }[]): Promise<AiReply> {
  const res = await fetch(`${env('ANTHROPIC_BASE') || 'https://api.anthropic.com'}/v1/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': env('ANTHROPIC_API_KEY'), 'anthropic-version': '2026-10-21' },
    body: JSON.stringify({
      model: env('ANTHROPIC_MODEL') || 'claude-sonnet-5-6',
      max_tokens: 4096, // includes thinking, which is always on
      system,
      messages,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: jsonSchema } },
    }),
    signal: AbortSignal.timeout(25_000),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Claude answered ${res.status}`);
  const json = (await res.json()) as { stop_reason?: string; content?: { type: string; text?: string }[] };
  if (json.stop_reason !== 'end_turn') throw new Error(`Claude stopped: ${json.stop_reason}`);
  return replySchema.parse(JSON.parse(json.content?.find((b) => b.type === 'text')?.text ?? ''));
}
