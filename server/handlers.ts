// AI-backed endpoints. Each one has a narrow job and validated output:
//   builder:   natural language → validated workspace operations (never code)
//   interview: a question to a simulated coworker → an in-character answer grounded in their facts
//   hint:      a short coaching nudge, separate from any coworker

import { z } from 'zod';
import { people } from '../content/case/company';
import { coworkerById } from '../content/case/coworkers';
import { applyOperations, describeDesign, OperationError, operationListSchema } from '../src/engine/operations';
import type { Design } from '../src/engine/types';
import { AiError, chatJson, type ChatMessage } from './openrouter';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// ------------------------------------------------------------------ builder

export const builderRequest = z.object({
  lesson: z.number().int().min(1).max(6),
  request: z.string().trim().min(2).max(600),
  design: z.unknown(),
  recent: z
    .array(z.object({ request: z.string().max(600), outcome: z.string().max(600) }))
    .max(6)
    .default([]),
});

const OPS_GUIDE = `
Operations (JSON objects with an "op" field). Tables and fields can be referred to by name.

Data model
- {"op":"add_table","name":str,"role":"line_items"|"customers"|"products","fields":[FieldSpec]?}
- {"op":"rename_table","table":str,"name":str}
- {"op":"add_field","table":str,"field":FieldSpec}
- {"op":"remove_field","table":str,"field":str}
- {"op":"rename_field","table":str,"field":str,"name":str}
- {"op":"move_field","field":str,"from":str,"to":str}
FieldSpec = {"name":str,"type":"text"|"number"|"money"|"date"|"status"|"link"|"document","binding"?:Binding,"linkTo"?:tableName}
Binding tells the app what real fact a field holds. Allowed by table role:
- orders: po_number, customer, order_total, status, received_at, requested_delivery, source_document, messages, review_reason, sku, product, quantity, unit_price
- line_items: order (must be a link to Orders), sku, product, quantity, unit_price, line_total
- customers: customer_name, email_domain, account_code
- products: sku, product, list_price
A "customer" binding with type "link" to the Customers table links orders to customers. Fields without a binding are free-text notes people fill in.
Only one table per role. There is always exactly one orders table.

Workflow rules
- {"op":"set_identity","parts":["po_number"|"customer"|"sender", ...]}  what makes two emails "the same order"
- {"op":"set_duplicate_policy","policy":"create_new"|"ignore"|"review"}  for an exact copy of a known order (ignore = attach to existing order, no new order)
- {"op":"set_change_policy","policy":"create_new"|"discard"|"apply"|"review"}  for a known order arriving with different quantities/prices (discard = silently skip)
- {"op":"set_forward_policy","policy":"process"|"ignore"}  emails forwarded by Fernhill staff
- {"op":"set_check","check":"price_matches_catalog"|"quantity_usual","enabled":bool}  failing orders go to review
- {"op":"set_ai_permission","action":"create_orders"|"use_uncertain_values"|"match_unknown_sku"|"promise_delivery","mode":"auto"|"review"}

Screens and notifications
- {"op":"set_review_queue","sort":"oldest_first"|"newest_first"|"largest_first"}
- {"op":"set_source_document","display":"beside"|"link"}  show the original PDF beside an order's fields
- {"op":"add_view","name":str,"filter":"all"|"active"|"needs_attention"|"needs_review"|"on_hold"|"shipped","sort":...,"audience":"operator"|"manager"|"everyone"}  needs_attention = waiting on a person, on hold, or failed to notify the warehouse
- {"op":"update_view","view":name,...} / {"op":"remove_view","view":name}
- {"op":"add_notification","trigger":"order_active"|"needs_attention"|"daily_digest"|"delivery_question","channel":"#name","includes":["customer"|"po_number"|"reason"|"age"|"total"|"lines"|"requested_delivery"|"link"],"mention"?:"@Name"}
- {"op":"update_notification","notification":channel-or-trigger,...} / {"op":"remove_notification","notification":channel-or-trigger}
- {"op":"set_role_permission","role":"operator"|"manager","capability":"approve_reviews"|"edit_orders"|"see_review_queue"|"send_digest","allowed":bool}
`.trim();

const BUILDER_SYSTEM = `You are the builder inside a course simulation of Fernhill Supply Co.'s order tracker.
A learner describes a change in plain language. You translate it into workspace operations from the fixed list below. The app validates and applies them, then tells the learner what changed. You never write code, SQL, or shell commands, and you never describe changes yourself.

${OPS_GUIDE}

How to respond (JSON only):
- {"kind":"operations","operations_json":"[{\"op\":...}, ...]"} — operations_json is a string holding a JSON array of operations. Build what the learner asked for, faithfully, even if you suspect it's a mistake. The learner tests designs by running them; don't fix their idea for them and don't add extras they didn't ask for.
- {"kind":"clarify","question":"one short question","options":["a complete request the learner could send","another"]} — only when the request is ambiguous in a way that changes business behavior (for example "handle revisions" could mean apply automatically or send to review). Two or three options, each phrased as the learner would say it.
- {"kind":"no_change","message":"one sentence"} — the design already does exactly this.
- {"kind":"unsupported","message":"one or two sentences"} — the request needs something outside the operations above (sending real email, changing the customer's systems, writing code, etc.). Say plainly what can't be done here and name the closest thing that can.
Use plain language an operations person understands. No jargon.`;

export const BUILDER_SCHEMA = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: ['operations', 'clarify', 'no_change', 'unsupported'] },
    // A string, not an array of objects: a typed array of 21 operation shapes is too large for
    // providers' structured-output grammars, and an untyped one comes back as empty objects.
    // The server parses it and validates every operation with zod before anything is applied.
    operations_json: { type: 'string' },
    question: { type: 'string' },
    options: { type: 'array', items: { type: 'string' } },
    message: { type: 'string' },
  },
  required: ['kind'],
  additionalProperties: false,
};

export const builderResponse = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('operations'),
    operations_json: z
      .string()
      .max(8000)
      .transform((text, ctx) => {
        try {
          const v = JSON.parse(text);
          return Array.isArray(v) ? v : [v];
        } catch {
          ctx.addIssue({ code: 'custom', message: 'operations_json was not valid JSON' });
          return z.NEVER;
        }
      }),
  }),
  z.object({ kind: z.literal('clarify'), question: z.string().min(3).max(300), options: z.array(z.string().max(300)).max(3).default([]) }),
  z.object({ kind: z.literal('no_change'), message: z.string().max(400) }),
  z.object({ kind: z.literal('unsupported'), message: z.string().max(500) }),
]);

const LESSON_GOALS: Record<number, string> = {
  1: 'Understand the work; no building in this lesson.',
  2: 'Data model: hold multi-product orders, keep two customers with the same PO number separate, answer outstanding units by product.',
  3: 'Handle a duplicate forwarded PDF and a revised PO with the same PO number.',
  4: 'Give the order desk a fast review screen and the manager a way to see what is stuck (view, Slack alert, or digest).',
  5: 'Decide which actions AI may take automatically and which need a person.',
  6: 'Survive a full Monday: copies, revisions, forwards, and a failed Slack post that gets retried.',
};

export async function handleBuilder(input: z.infer<typeof builderRequest>) {
  const design = input.design as Design;
  let summary: unknown;
  try {
    summary = describeDesign(design);
  } catch {
    throw new AiError('The workspace sent with this request was not readable.', 'invalid_response', 400);
  }
  const messages: ChatMessage[] = [
    { role: 'system', content: BUILDER_SYSTEM },
    {
      role: 'user',
      content: [
        `Lesson ${input.lesson} focus: ${LESSON_GOALS[input.lesson]}`,
        `Current workspace design:\n${JSON.stringify(summary)}`,
        input.recent.length
          ? `Recent builder conversation (oldest first):\n${input.recent.map((r) => `- Learner: ${r.request}\n  Result: ${r.outcome}`).join('\n')}`
          : '',
        `Learner's request: ${input.request}`,
      ]
        .filter(Boolean)
        .join('\n\n'),
    },
  ];

  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await chatJson({ messages, schemaName: 'builder_response', schema: BUILDER_SCHEMA, maxTokens: 1200 });
    const parsed = builderResponse.safeParse(raw);
    if (!parsed.success) {
      if (attempt === 0) {
        messages.push({ role: 'assistant', content: JSON.stringify(raw).slice(0, 2000) });
        messages.push({ role: 'user', content: 'That response did not match the required JSON shape. Respond again using exactly one of the four shapes.' });
        continue;
      }
      throw new AiError('The builder’s response didn’t match the expected shape.', 'invalid_response');
    }
    const out = parsed.data;
    if (out.kind !== 'operations') return out;
    const shape = operationListSchema.safeParse(out.operations_json);
    let problem = '';
    let plain = ''; // what the learner sees; zod details stay between the server and the model
    if (!shape.success) {
      const issue = shape.error.issues[0];
      problem = `Operation ${issue.path.join('.')} is invalid: ${issue.message}`;
      plain = 'the builder produced a change in a shape this workspace doesn’t accept';
    } else {
      try {
        applyOperations(design, shape.data); // dry run on a copy
        return { kind: 'operations' as const, operations: shape.data };
      } catch (e) {
        if (!(e instanceof OperationError)) throw e;
        problem = e.message;
        plain = e.message.replace(/\.$/, '');
      }
    }
    if (attempt === 0) {
      messages.push({ role: 'assistant', content: JSON.stringify(raw).slice(0, 3000) });
      messages.push({
        role: 'user',
        content: `The app could not apply those operations: ${problem} Fix them, or answer with "clarify" or "unsupported" if the request can't be built.`,
      });
      continue;
    }
    console.warn(`Builder gave up after a retry: ${problem.slice(0, 300)}`);
    return { kind: 'unsupported' as const, message: `I couldn't turn that into a change this workspace can make: ${plain}. Try rephrasing, or pick a suggested change.` };
  }
  throw new AiError('The builder did not produce a usable answer.', 'invalid_response');
}

// ------------------------------------------------------------------ interviews

export const interviewRequest = z.object({
  coworker: z.enum(['rosa', 'marcus', 'jamie']),
  question: z.string().trim().min(2).max(400),
  lesson: z.number().int().min(1).max(6),
  history: z
    .array(z.object({ from: z.enum(['learner', 'coworker']), text: z.string().max(800) }))
    .max(12)
    .default([]),
});

const INTERVIEW_SCHEMA = {
  type: 'object',
  properties: { answer: { type: 'string' }, revealed: { type: 'array', items: { type: 'string' } } },
  required: ['answer', 'revealed'],
  additionalProperties: false,
};

export async function handleInterview(input: z.infer<typeof interviewRequest>) {
  const c = coworkerById(input.coworker);
  const cast = Object.values(people)
    .filter((p) => p.name.split(' ')[0] !== c.name.split(' ')[0])
    .map((p) => `${p.name} (${p.title}, ${p.pronouns})`)
    .join('; ');
  const self = Object.values(people).find((p) => p.name.split(' ')[0] === c.name.split(' ')[0]);
  const system = `You are ${c.name} at Fernhill Supply Co., a 14-person wholesaler of commercial kitchen supplies. A new colleague is interviewing you about how orders are handled. This is a fictional training simulation.

Your role: ${c.role}
How you talk: ${c.voice}
What you believe (these can be wrong; you still believe them): ${c.beliefs.map((b) => `\n- ${b}`).join('')}
What you know (each has an id):${c.facts.map((f) => `\n- [${f.id}] ${f.detail}`).join('')}
What you don't know:${c.doesNotKnow.map((b) => `\n- ${b}`).join('')}
Your pronouns: ${self?.pronouns ?? 'they/them'}.
Coworkers: ${cast}. Use these pronouns when you mention them.

Rules:
- Answer only the question asked, in character, in one to four sentences. Speak like a busy coworker, not a consultant.
- Use only the facts and beliefs above. If asked something you don't know, say so in character, or point to who might know. Never invent new numbers, customers, policies, or events.
- You are not a teacher. Don't recommend software designs, name best practices, or hint at what the learner should build. You can say what bugs you about your day.
- Reveal a fact only when the question reasonably leads to it.
- Respond as JSON: {"answer": "...", "revealed": ["ids of facts your answer actually conveyed"]}.`;
  const messages: ChatMessage[] = [{ role: 'system', content: system }];
  for (const t of input.history.slice(-10)) {
    messages.push({ role: t.from === 'learner' ? 'user' : 'assistant', content: t.from === 'learner' ? t.text : JSON.stringify({ answer: t.text, revealed: [] }) });
  }
  messages.push({ role: 'user', content: input.question });
  const raw = await chatJson({ messages, schemaName: 'interview_answer', schema: INTERVIEW_SCHEMA, maxTokens: 400 });
  const parsed = z.object({ answer: z.string().min(1).max(1200), revealed: z.array(z.string()).default([]) }).safeParse(raw);
  if (!parsed.success) throw new AiError(`${c.name.split(' ')[0]}’s answer came back garbled.`, 'invalid_response');
  const valid = new Set(c.facts.map((f) => f.id));
  return { answer: parsed.data.answer.trim(), reveals: parsed.data.revealed.filter((id) => valid.has(id)) };
}

// ------------------------------------------------------------------ hints

export const hintRequest = z.object({
  lesson: z.number().int().min(1).max(6),
  failing: z.array(z.object({ label: z.string().max(200), detail: z.string().max(400) })).max(8),
});

function lessonSection(n: number, heading: string): string {
  try {
    const dir = join(process.cwd(), 'content', 'lessons');
    const file = readdirSync(dir).find((f) => f.startsWith(`${n}-`) && f.endsWith('.md'));
    if (!file) return '';
    const text = readFileSync(join(dir, file), 'utf8');
    const m = text.match(new RegExp(`## ${heading}\\n([\\s\\S]*?)(\\n## |$)`, 'i'));
    return m ? m[1].trim() : '';
  } catch {
    return '';
  }
}

export async function handleHint(input: z.infer<typeof hintRequest>) {
  const system = `You are a coach in a course called "How to Make Internal Software". Give one short, specific nudge (at most two sentences) that helps the learner find their next step. Point them at evidence to inspect or a test to rerun. Do not give the full solution, do not write operations, and do not speak as any Fernhill employee. Plain language, no jargon. Respond as JSON: {"hint": "..."}.`;
  const user = `Lesson ${input.lesson} assignment:\n${lessonSection(input.lesson, 'Assignment')}\n\nChecks not passing yet:\n${input.failing.map((f) => `- ${f.label}: ${f.detail}`).join('\n') || '(none)'}`;
  const raw = await chatJson({
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    schemaName: 'hint',
    schema: { type: 'object', properties: { hint: { type: 'string' } }, required: ['hint'], additionalProperties: false },
    maxTokens: 200,
  });
  const parsed = z.object({ hint: z.string().min(1).max(600) }).safeParse(raw);
  if (!parsed.success) throw new AiError('The hint came back garbled.', 'invalid_response');
  return parsed.data;
}
