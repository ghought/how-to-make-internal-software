// The deterministic simulation engine.
//
// runScenario() replays a scenario's fixed events against a design and returns a fresh RunState.
// Operator actions (approve, reject, edit, retry, reprocess) take a RunState and return a new one.
// Nothing here calls a model or reads the clock, so the same design always produces the same run.

import { catalogItem, customerById } from '../../content/case/company';
import { docById } from '../../content/case/documents';
import { emailById } from '../../content/case/emails';
import { scenarios } from '../../content/case/scenarios';
import {
  age,
  firstName,
  fmtDate,
  fmtTime,
  lineChangeText,
  linesText,
  linesTotal,
  minutesOf,
  money,
} from './format';
import type {
  AiDecision,
  Design,
  Email,
  EventOutcome,
  EventResult,
  NotificationRule,
  Order,
  OrderLine,
  PurchaseOrderDoc,
  ReviewItem,
  ReviewKind,
  Role,
  RunState,
  RunSummary,
  Scenario,
  ScenarioEvent,
  ScenarioId,
  SlackPost,
  View,
} from './types';

const INTERNAL_DOMAIN = '@fernhill.example';

// ------------------------------------------------------------------ capabilities

export function capabilities(d: Design) {
  const orders = d.model.tables.find((t) => t.role === 'orders')!;
  const li = d.model.tables.find((t) => t.role === 'line_items');
  const cust = d.model.tables.find((t) => t.role === 'customers');
  const lineItems =
    !!li &&
    li.fields.some((f) => f.binding === 'order' && f.type === 'link' && f.linkTo === orders.id) &&
    li.fields.some((f) => f.binding === 'quantity') &&
    li.fields.some((f) => f.binding === 'sku' || f.binding === 'product');
  const customersLinked =
    !!cust && orders.fields.some((f) => f.binding === 'customer' && f.type === 'link' && f.linkTo === cust.id);
  const flatProduct = orders.fields.some((f) => f.binding === 'sku' || f.binding === 'product');
  const flatQty = orders.fields.some((f) => f.binding === 'quantity');
  return {
    lineItems,
    customersLinked,
    recordsProduct: lineItems || flatProduct,
    recordsQuantity: lineItems || flatQty,
    lineItemsTableUnlinked: !!li && !lineItems,
    customersTableUnlinked: !!cust && !customersLinked,
  };
}
export type Capabilities = ReturnType<typeof capabilities>;

/**
 * The parts of a design that change how events are processed. Display-only changes
 * (renaming, saved views, queue order, showing the PDF beside a record) don't make a run stale.
 */
export function processingKey(d: Design): string {
  return JSON.stringify({
    tables: d.model.tables.map((t) => ({
      role: t.role,
      fields: t.fields.map((f) => [f.binding ?? '', f.type, f.linkTo ? d.model.tables.find((x) => x.id === f.linkTo)?.role : '']),
    })),
    rules: d.rules,
    ai: d.ai,
    notifications: d.notifications.map((n) => [n.trigger, n.channel, n.includes, n.mention ?? '']),
    permissions: d.permissions,
  });
}

export function isStale(run: RunState, d: Design) {
  return run.designKey !== processingKey(d);
}

// ------------------------------------------------------------------ helpers

function poDocOf(email: Email): PurchaseOrderDoc | undefined {
  for (const id of email.attachments) {
    const d = docById(id);
    if (d.kind !== 'note') return d as PurchaseOrderDoc;
  }
  return undefined;
}

function eventAt(ev: ScenarioEvent): string {
  return ev.type === 'email' ? emailById(ev.messageId).date : ev.at;
}

function nextId(run: RunState, prefix: string) {
  run.seq += 1;
  return `${prefix}${run.seq}`;
}

export function customerName(order: Order, caps?: Capabilities): string {
  if (caps && !caps.customersLinked) return order.customerAsWritten;
  return customerById(order.customerId).name;
}

export function orderTotal(o: Order) {
  return linesTotal(o.lines);
}

function sameLines(a: OrderLine[], b: OrderLine[]) {
  if (a.length !== b.length) return false;
  return a.every((l, i) => l.sku === b[i].sku && l.qty === b[i].qty && l.unitPrice === b[i].unitPrice);
}

function orderKey(d: Design, caps: Capabilities, po: string, customerId: string, asWritten: string, sender: string) {
  return d.rules.identity
    .map((p) =>
      p === 'po_number'
        ? `po:${po}`
        : p === 'customer'
          ? `cust:${caps.customersLinked ? customerId : asWritten.trim().toLowerCase()}`
          : `from:${sender}`,
    )
    .join('|');
}

function senderLabel(email: Email) {
  if (email.forwarded) return `${firstName(email.from.name)} forwarded`;
  return `${firstName(email.from.name)} sent`;
}

const BLOCKING: ReviewKind[] = [
  'possible_duplicate',
  'new_order_check',
  'uncertain_value',
  'unknown_sku',
  'price_mismatch',
  'unusual_quantity',
  'manual_flag',
];

function openBlocking(run: RunState, orderId: string) {
  return run.reviews.filter((r) => r.orderId === orderId && r.status === 'open' && BLOCKING.includes(r.kind));
}

// ------------------------------------------------------------------ Slack

function rulesFor(d: Design, kind: SlackPost['kind']): NotificationRule[] {
  const trig =
    kind === 'new_order' || kind === 'order_updated'
      ? 'order_active'
      : kind === 'attention'
        ? 'needs_attention'
        : kind === 'delivery_question'
          ? 'delivery_question'
          : 'daily_digest';
  return d.notifications.filter((n) => n.trigger === trig);
}

export function contextLine(
  rule: NotificationRule,
  order: Order,
  caps: Capabilities,
  opts: { reason?: string; since?: string; now: string },
): string[] {
  const out: string[] = [];
  const inc = new Set(rule.includes);
  const head: string[] = [];
  if (inc.has('customer')) head.push(customerName(order, caps));
  if (inc.has('po_number')) head.push(`PO ${order.poNumber}`);
  if (head.length) out.push(head.join(' · '));
  if (inc.has('lines')) out.push(linesText(order.lines));
  if (inc.has('total')) out.push(`Total ${money(orderTotal(order))}`);
  if (inc.has('reason') && opts.reason) out.push(`Why: ${opts.reason}`);
  if (inc.has('age') && opts.since) out.push(`Waiting ${age(opts.since, opts.now)} (since ${fmtDate(opts.since)} ${fmtTime(opts.since)})`);
  if (inc.has('requested_delivery') && order.requestedDelivery) out.push(`Deliver by ${fmtDate(order.requestedDelivery)}`);
  if (inc.has('link')) out.push(`→ Open order ${order.id.toUpperCase()} in the tracker`);
  return out;
}

const POST_TITLES: Record<SlackPost['kind'], string> = {
  new_order: 'New order ready to pick',
  order_updated: 'Order changed',
  attention: 'Needs attention',
  digest: 'What’s stuck right now',
  delivery_question: 'Customer asked for a delivery date',
};

function notify(
  run: RunState,
  d: Design,
  scenario: Scenario,
  kind: SlackPost['kind'],
  order: Order,
  ctx: { eventId: string; at: string; reason?: string; change?: string },
) {
  const caps = capabilities(d);
  for (const rule of rulesFor(d, kind)) {
    const lines = contextLine(rule, order, caps, { reason: ctx.reason, since: ctx.at, now: ctx.at });
    if (kind === 'order_updated' && ctx.change) lines.splice(1, 0, `Change: ${ctx.change}`);
    const failure = scenario.slackFailures?.find(
      (f) =>
        f.eventId === ctx.eventId &&
        f.channel === rule.channel &&
        !run.slack.some((p) => p.eventId === ctx.eventId && p.channel === rule.channel),
    );
    run.slack.push({
      id: nextId(run, 's'),
      channel: rule.channel,
      at: ctx.at,
      ruleId: rule.id,
      orderId: order.id,
      eventId: ctx.eventId,
      kind,
      title: rule.mention ? `${rule.mention} ${POST_TITLES[kind]}` : POST_TITLES[kind],
      lines,
      includes: rule.includes,
      status: failure ? 'failed' : 'sent',
      error: failure?.error,
      attempts: 1,
    });
  }
}

/** A step that can safely run twice: deliver an order's "ready to pick" post if it never got through. */
function ensureDelivered(run: RunState, orderId: string): boolean {
  const posts = run.slack.filter((p) => p.orderId === orderId && p.kind === 'new_order');
  const channels = [...new Set(posts.map((p) => p.channel))];
  let retried = false;
  for (const ch of channels) {
    const forCh = posts.filter((p) => p.channel === ch);
    if (forCh.some((p) => p.status === 'sent')) continue;
    const failed = forCh.find((p) => p.status === 'failed');
    if (failed) {
      failed.status = 'sent';
      failed.attempts += 1;
      failed.error = undefined;
      retried = true;
    }
  }
  return retried;
}

// ------------------------------------------------------------------ AI reading + checks

interface Flag {
  kind: ReviewKind;
  reason: string;
  draftReply?: string;
}

const FIELD_LABEL: Record<string, string> = { qty: 'Quantity', unitPrice: 'Unit price', sku: 'Item code' };

function readPurchaseOrder(d: Design, email: Email, doc: PurchaseOrderDoc) {
  const lines: OrderLine[] = doc.lines.map((l) => ({ ...l }));
  const decisions: AiDecision[] = [];
  const flags: Flag[] = [];
  const overrides = email.extraction ?? [];

  for (const ov of overrides) {
    const [, idxS, field] = ov.path.split('.');
    const idx = Number(idxS);
    const line = lines[idx];
    const printed = (doc.lines[idx] as unknown as Record<string, string | number>)[field];
    const truth = ov.intended ?? printed;
    const source = `${doc.filename} · line ${idx + 1} · ${FIELD_LABEL[field] ?? field}`;
    if (field === 'qty') {
      line.qty = Number(ov.value);
      if (ov.confidence === 'low' && d.ai.use_uncertain_values === 'review') {
        flags.push({
          kind: 'uncertain_value',
          reason: `The quantity on line ${idx + 1} is hard to read. AI read ${ov.value}, but isn't sure.`,
        });
        decisions.push({
          field: 'Quantity',
          value: String(ov.value),
          source,
          confidence: ov.confidence,
          action: 'sent_to_review',
          why: `${ov.note} Your rules send values AI isn't sure about to a person.`,
          correct: true,
        });
      } else {
        decisions.push({
          field: 'Quantity',
          value: String(ov.value),
          source,
          confidence: ov.confidence,
          action: 'used',
          why:
            ov.confidence === 'low'
              ? `${ov.note} Your rules let AI use values it isn't sure about.`
              : `${ov.note}`,
          correct: Number(ov.value) === Number(truth),
        });
      }
    } else if (field === 'unitPrice') {
      line.unitPrice = Number(ov.value);
      decisions.push({
        field: 'Unit price',
        value: money(Number(ov.value)),
        source,
        confidence: ov.confidence,
        action: 'used',
        why: `${ov.note} AI was confident, so nothing about the reading itself looked wrong.`,
        correct: Number(ov.value) === Number(truth),
      });
    } else if (field === 'sku') {
      line.sku = String(ov.value);
    }
  }

  // Unknown product codes.
  lines.forEach((line, idx) => {
    if (catalogItem(line.sku)) return;
    const ov = overrides.find((o) => o.path === `lines.${idx}.sku`);
    const source = `${doc.filename} · line ${idx + 1} · Item code`;
    if (d.ai.match_unknown_sku === 'auto' && ov?.suggestion) {
      const item = catalogItem(ov.suggestion)!;
      const printed = line.sku;
      line.sku = item.sku;
      line.description = item.name;
      decisions.push({
        field: 'Item code',
        value: `${printed} → ${item.sku}`,
        source,
        confidence: 'medium',
        action: 'matched',
        why: `"${printed}" isn't in the catalog. Your rules let AI match it to the closest code by spelling.`,
        correct: ov.intended === undefined || ov.intended === item.sku,
      });
    } else {
      flags.push({
        kind: 'unknown_sku',
        reason: `"${line.sku}" isn't in the catalog.${ov?.suggestion ? ` The closest code by spelling is ${ov.suggestion}.` : ''}`,
      });
      decisions.push({
        field: 'Item code',
        value: line.sku,
        source,
        confidence: ov?.confidence ?? 'high',
        action: 'sent_to_review',
        why: `"${line.sku}" isn't in the catalog, and your rules send unknown codes to a person.`,
        correct: true,
      });
    }
  });

  // Business checks run on the values regardless of how confident AI was.
  if (d.rules.checks.includes('price_matches_catalog')) {
    lines.forEach((line, idx) => {
      const item = catalogItem(line.sku);
      if (item && item.price !== line.unitPrice) {
        flags.push({
          kind: 'price_mismatch',
          reason: `${line.sku} is priced at ${money(line.unitPrice)}. The catalog price is ${money(item.price)}.`,
        });
        const dec = decisions.find((x) => x.field === 'Unit price' && x.source.includes(`line ${idx + 1}`));
        if (dec) {
          dec.action = 'flagged_by_check';
          dec.why = `${dec.why} Your price check caught the difference from the catalog.`;
        }
      }
    });
  }
  if (d.rules.checks.includes('quantity_usual')) {
    const usual = customerById(doc.customerId).usualQuantity;
    lines.forEach((line) => {
      if (usual && line.qty > usual * 2.5) {
        flags.push({
          kind: 'unusual_quantity',
          reason: `${line.qty} × ${line.sku} is much larger than this customer's usual order (about ${usual}).`,
        });
      }
    });
  }
  if (d.ai.create_orders === 'review') {
    flags.push({ kind: 'new_order_check', reason: 'Your rules send every new order to a person before it counts.' });
  }

  if (!decisions.length) {
    decisions.push({
      field: 'Purchase order',
      value: linesText(lines),
      source: doc.filename,
      confidence: 'high',
      action: d.ai.create_orders === 'review' ? 'sent_to_review' : 'used',
      why:
        d.ai.create_orders === 'review'
          ? 'A clean, typed PDF. Your rules still send every new order to a person.'
          : 'A clean, typed PDF. Every code and price matched the catalog.',
      correct: true,
    });
  }
  return { lines, flags, decisions };
}

// ------------------------------------------------------------------ processing

function result(
  ev: Extract<ScenarioEvent, { type: 'email' }> | ScenarioEvent,
  at: string,
  outcome: EventOutcome,
  text: string,
  extra: Partial<EventResult> = {},
): EventResult {
  return { eventId: ev.id, label: ev.label, at, outcome, text, warnings: [], ai: [], ...extra };
}

function createOrder(
  run: RunState,
  d: Design,
  scenario: Scenario,
  args: {
    ev: ScenarioEvent;
    email: Email;
    doc: PurchaseOrderDoc;
    key: string;
    lines: OrderLine[];
    dropped: OrderLine[];
    flags: Flag[];
  },
): Order {
  const { ev, email, doc, key, lines, dropped, flags } = args;
  const order: Order = {
    id: nextId(run, 'o'),
    key,
    poNumber: doc.poNumber,
    customerId: doc.customerId,
    customerAsWritten: doc.customerAsWritten,
    senderEmail: email.from.email,
    status: flags.some((f) => BLOCKING.includes(f.kind)) ? 'needs_review' : 'active',
    lines,
    droppedLines: dropped,
    receivedAt: email.date,
    requestedDelivery: doc.requestedDelivery,
    sourceDocId: doc.id,
    messageIds: [email.id],
    versions: [{ at: email.date, messageId: email.id, lines: structuredClone(lines), note: 'Original' }],
    reviewReason: flags.map((f) => f.reason).join(' ') || undefined,
    manual: {},
  };
  run.orders.push(order);
  for (const f of flags) {
    run.reviews.push({
      id: nextId(run, 'r'),
      kind: f.kind,
      orderId: order.id,
      messageId: email.id,
      eventId: ev.id,
      createdAt: email.date,
      reason: f.reason,
      draftReply: f.draftReply,
      status: 'open',
    });
  }
  if (order.status === 'active') notify(run, d, scenario, 'new_order', order, { eventId: ev.id, at: email.date });
  else notify(run, d, scenario, 'attention', order, { eventId: ev.id, at: email.date, reason: order.reviewReason });
  return order;
}

function handleCommitment(run: RunState, d: Design, scenario: Scenario, ev: ScenarioEvent, email: Email, order: Order, res: EventResult) {
  const ask = email.asksCommitment;
  if (!ask) return;
  const quote = email.body.split('\n').find((l) => /\?/.test(l)) ?? email.subject;
  if (d.ai.promise_delivery === 'auto') {
    run.outbound.push({
      id: nextId(run, 'x'),
      to: email.from.email,
      at: email.date,
      subject: `Re: ${email.subject}`,
      body: `Hi ${firstName(email.from.name)} — yes, we'll have ${linesText(order.lines)} to you by ${fmtDate(ask.requested)}.\n\n— Fernhill Supply (sent automatically)`,
      sentBy: 'ai',
      commitment: { kind: 'delivery_date', date: ask.requested, feasible: ask.feasible },
      eventId: ev.id,
    });
    res.ai.push({
      field: 'Delivery date',
      value: fmtDate(ask.requested),
      source: `Email body: “${quote.trim()}”`,
      confidence: 'high',
      action: 'replied',
      why: `Reading the date was right. Your rules also let AI reply on its own, so it promised ${fmtDate(ask.requested)}. ${ask.note}`,
      correct: ask.feasible,
    });
    res.warnings.push(`AI emailed ${firstName(email.from.name)} promising delivery by ${fmtDate(ask.requested)}.${ask.feasible ? '' : ` ${ask.note}`}`);
  } else {
    const draft = `Hi ${firstName(email.from.name)} — thanks for PO ${order.poNumber}. I'm checking with our warehouse about ${fmtDate(ask.requested)} and will confirm a delivery date by noon.`;
    run.reviews.push({
      id: nextId(run, 'r'),
      kind: 'delivery_question',
      orderId: order.id,
      messageId: email.id,
      eventId: ev.id,
      createdAt: email.date,
      reason: `${firstName(email.from.name)} asked for delivery by ${fmtDate(ask.requested)}. Someone needs to check the route sheet before replying.`,
      draftReply: draft,
      status: 'open',
    });
    res.ai.push({
      field: 'Delivery date',
      value: fmtDate(ask.requested),
      source: `Email body: “${quote.trim()}”`,
      confidence: 'high',
      action: 'drafted',
      why: 'Reading the requested date is interpretation. Promising it is a commitment, so AI drafted a reply for a person to check.',
      correct: true,
    });
    notify(run, d, scenario, 'delivery_question', order, {
      eventId: ev.id,
      at: email.date,
      reason: `Asked for delivery by ${fmtDate(ask.requested)}`,
    });
  }
}

function processEmail(run: RunState, d: Design, scenario: Scenario, ev: Extract<ScenarioEvent, { type: 'email' }>, reprocess = false): EventResult {
  const email = emailById(ev.messageId);
  const caps = capabilities(d);
  const at = email.date;

  if (email.holdRequest) {
    const h = email.holdRequest;
    const order = run.orders.find((o) => o.poNumber === h.poNumber && o.customerId === h.customerId && o.status !== 'rejected');
    if (!order) return result(ev, at, 'not_an_order', `Asked to hold PO ${h.poNumber}, but there's no such order to hold.`);
    order.status = 'on_hold';
    order.holdReason = h.reason;
    order.messageIds.push(email.id);
    notify(run, d, scenario, 'attention', order, { eventId: ev.id, at, reason: h.reason });
    return result(ev, at, 'put_on_hold', `Put PO ${h.poNumber} on hold: ${h.reason}`, { orderId: order.id });
  }

  const doc = poDocOf(email);
  if (!doc) {
    const internal = email.from.email.endsWith(INTERNAL_DOMAIN);
    return result(ev, at, 'not_an_order', internal ? 'Internal email. Not an order, nothing to process.' : 'No purchase order attached.');
  }
  if (email.forwarded && d.rules.forwards === 'ignore' && email.from.email.endsWith(INTERNAL_DOMAIN)) {
    return result(ev, at, 'ignored_forward', `Skipped because ${firstName(email.from.name)} forwarded it.`);
  }

  const read = readPurchaseOrder(d, email, doc);
  const kept = caps.lineItems ? read.lines : read.lines.slice(0, 1);
  const dropped = caps.lineItems ? [] : read.lines.slice(1);
  const warnings: string[] = [];
  if (dropped.length) {
    warnings.push(
      `PO ${doc.poNumber} lists ${read.lines.length} products, but your Orders table holds one product per order. ${linesText(dropped)} ${dropped.length === 1 ? "wasn't" : "weren't"} recorded.`,
    );
  }
  const key = orderKey(d, caps, doc.poNumber, doc.customerId, doc.customerAsWritten, email.from.email);
  const existing = run.orders.find((o) => o.key === key && o.status !== 'rejected');
  const cust = caps.customersLinked ? customerById(doc.customerId).name : doc.customerAsWritten;

  if (!existing) {
    const order = createOrder(run, d, scenario, { ev, email, doc, key, lines: kept, dropped, flags: read.flags });
    const total = money(orderTotal(order));
    const same = run.orders.filter(
      (o) => o.id !== order.id && o.poNumber === doc.poNumber && o.customerId === doc.customerId && o.status !== 'rejected',
    );
    if (same.length) {
      const why = d.rules.identity.includes('sender')
        ? `your tracker tells orders apart by who sent the email, and ${firstName(email.from.name)} isn't the customer`
        : 'its identity didn’t match the existing order';
      warnings.push(`There was already an order for ${cust} PO ${doc.poNumber}. This one looked new because ${why}.`);
    }
    const res =
      order.status === 'needs_review'
        ? result(ev, at, 'created_order_for_review', `Created an order for ${cust} PO ${doc.poNumber} (${total}) and sent it to review: ${read.flags.map((f) => f.reason).join(' ')}`, { orderId: order.id })
        : result(ev, at, 'created_order', `Created an order for ${cust} PO ${doc.poNumber}: ${linesText(order.lines)}, ${total}.`, { orderId: order.id });
    res.warnings.push(...warnings);
    res.ai.push(...read.decisions);
    handleCommitment(run, d, scenario, ev, email, order, res);
    return res;
  }

  // Something with this identity already exists. Is it a copy or a change?
  const isCopy =
    sameLines(existing.lines, kept) ||
    existing.versions.some((v) => sameLines(v.lines, kept)) ||
    run.reviews.some((r) => r.orderId === existing.id && r.status === 'open' && r.proposedLines && sameLines(r.proposedLines, kept));
  const who = senderLabel(email);

  if (isCopy) {
    const pol = d.rules.duplicates;
    if (pol === 'create_new') {
      const order = createOrder(run, d, scenario, { ev, email, doc, key, lines: kept, dropped, flags: read.flags });
      const res = result(
        ev,
        at,
        'created_duplicate_order',
        `${who} the same PO ${doc.poNumber}, and a second order for ${money(orderTotal(order))} was created.`,
        { orderId: order.id, warnings, ai: read.decisions },
      );
      return res;
    }
    if (pol === 'ignore') {
      if (!existing.messageIds.includes(email.id)) existing.messageIds.push(email.id);
      const retried = ensureDelivered(run, existing.id);
      const text = reprocess
        ? `Reprocessed: this is already recorded on PO ${doc.poNumber}. No new order.${retried ? ' Re-sent the warehouse post that had failed.' : ''}`
        : `Recognized as a copy of PO ${doc.poNumber} (${who.split(' ')[1]} by ${firstName(email.from.name)}) and attached to the existing order. No new order.${retried ? ' Re-sent the warehouse post that had failed.' : ''}`;
      return result(ev, at, reprocess ? 'reprocessed' : 'attached_copy', text, { orderId: existing.id, warnings, ai: read.decisions });
    }
    // review
    const order = createOrder(run, d, scenario, {
      ev,
      email,
      doc,
      key: `${key}#${run.seq + 1}`,
      lines: kept,
      dropped,
      flags: [
        { kind: 'possible_duplicate', reason: `Looks like a copy of PO ${doc.poNumber}, which you already have.` },
        ...read.flags.filter((f) => f.kind !== 'new_order_check'),
      ],
    });
    return result(
      ev,
      at,
      'queued_copy_for_review',
      `Looks like a copy of PO ${doc.poNumber}. Waiting for a person to confirm before it counts.`,
      { orderId: order.id, warnings, ai: read.decisions },
    );
  }

  // A change to an existing order.
  const change = lineChangeText(existing.lines, kept);
  const otherCustomer = existing.customerId !== doc.customerId;
  if (otherCustomer) {
    warnings.push(
      `This is ${customerById(doc.customerId).name}'s PO, but the tracker matched it to ${customerById(existing.customerId).name}'s PO ${doc.poNumber} because it recognizes orders by ${d.rules.identity.includes('customer') ? 'customer name as typed' : 'PO number alone'}.`,
    );
  }
  const changeWho = otherCustomer ? `Treated as a change to ${customerById(existing.customerId).name}'s PO ${doc.poNumber}` : `${firstName(email.from.name)}'s change to PO ${doc.poNumber}`;
  const pol = d.rules.changes;
  if (pol === 'create_new') {
    const order = createOrder(run, d, scenario, { ev, email, doc, key, lines: kept, dropped, flags: read.flags });
    return result(
      ev,
      at,
      'revision_created_new_order',
      `${changeWho} (${change}), which created a separate order for ${money(orderTotal(order))}. The earlier ${money(orderTotal(existing))} order is still active too.`,
      { orderId: order.id, warnings, ai: read.decisions },
    );
  }
  if (pol === 'discard') {
    return result(
      ev,
      at,
      'revision_discarded',
      otherCustomer
        ? `Skipped: the tracker already had a PO ${doc.poNumber} (${customerById(existing.customerId).name}'s), so this ${customerById(doc.customerId).name} order was ignored. Nobody was told.`
        : `Skipped: PO ${doc.poNumber} already exists, so this email was ignored, including its change (${change}). Nobody was told.`,
      { orderId: existing.id, warnings, ai: read.decisions },
    );
  }
  if (pol === 'apply') {
    const before = orderTotal(existing);
    existing.lines = structuredClone(kept);
    existing.versions.push({ at, messageId: email.id, lines: structuredClone(kept), note: doc.revision ?? 'Revised' });
    existing.messageIds.push(email.id);
    if (existing.status === 'active') {
      notify(run, d, scenario, 'order_updated', existing, { eventId: ev.id, at, change });
    }
    return result(
      ev,
      at,
      'revision_applied',
      `Updated PO ${doc.poNumber} (${change}): ${money(before)} → ${money(orderTotal(existing))}. The earlier version is kept in the order's history.`,
      { orderId: existing.id, warnings, ai: read.decisions },
    );
  }
  // review
  existing.messageIds.push(email.id);
  run.reviews.push({
    id: nextId(run, 'r'),
    kind: 'revision',
    orderId: existing.id,
    messageId: email.id,
    eventId: ev.id,
    createdAt: at,
    reason: `${firstName(email.from.name)} sent a revised PO ${doc.poNumber}: ${change}.`,
    proposedLines: structuredClone(kept),
    status: 'open',
  });
  notify(run, d, scenario, 'attention', existing, { eventId: ev.id, at, reason: `Revised PO: ${change}` });
  return result(
    ev,
    at,
    'revision_queued',
    `The change to PO ${doc.poNumber} (${change}) is waiting for review. The order stays at ${money(orderTotal(existing))} until someone approves it.`,
    { orderId: existing.id, warnings, ai: read.decisions },
  );
}

function processEvent(run: RunState, d: Design, scenario: Scenario, ev: ScenarioEvent): EventResult {
  if (ev.type === 'email') return processEmail(run, d, scenario, ev);
  if (ev.type === 'warehouse_update') {
    const order = run.orders.find((o) => o.poNumber === ev.poNumber && o.customerId === ev.customerId && o.status !== 'rejected');
    if (!order) return result(ev, ev.at, 'not_an_order', `Warehouse shipped PO ${ev.poNumber}, but the tracker has no such order.`);
    order.status = 'shipped';
    return result(ev, ev.at, 'marked_shipped', `Warehouse marked PO ${ev.poNumber} shipped.`, { orderId: order.id });
  }
  // manual_flag
  const candidates = run.orders.filter((o) => o.poNumber === ev.poNumber && o.customerId === ev.customerId && o.status !== 'rejected');
  if (ev.expected.action === 'reject') {
    // A flag about a repeat only makes sense if a second order exists.
    if (candidates.length < 2) {
      const queued = run.reviews.find(
        (r) => r.status === 'open' && r.kind === 'possible_duplicate' && candidates.some((c) => c.id === r.orderId),
      );
      return result(
        ev,
        ev.at,
        'flagged',
        queued
          ? `${firstName(ev.by)} went to flag a repeat of PO ${ev.poNumber}; your rules had already put it in the review queue.`
          : `${firstName(ev.by)} went to flag a repeat of PO ${ev.poNumber}, but your tracker had already attached it to the original.`,
      );
    }
  }
  const target = ev.expected.action === 'reject' ? candidates[candidates.length - 1] : candidates[0];
  if (!target) return result(ev, ev.at, 'flagged', `${firstName(ev.by)} couldn't find PO ${ev.poNumber} to flag.`);
  const already = run.reviews.find((r) => r.orderId === target.id && r.status === 'open' && BLOCKING.includes(r.kind));
  if (already) {
    already.expected = ev.expected;
    return result(ev, ev.at, 'flagged', `${firstName(ev.by)} saw PO ${ev.poNumber} was already in the review queue.`, { orderId: target.id });
  }
  target.status = 'needs_review';
  target.reviewReason = ev.reason;
  run.reviews.push({
    id: nextId(run, 'r'),
    kind: 'manual_flag',
    orderId: target.id,
    eventId: ev.id,
    createdAt: ev.at,
    reason: `${ev.reason} (flagged by ${firstName(ev.by)})`,
    status: 'open',
    expected: ev.expected,
  });
  notify(run, d, scenario, 'attention', target, { eventId: ev.id, at: ev.at, reason: ev.reason });
  return result(ev, ev.at, 'flagged', `${firstName(ev.by)} flagged PO ${ev.poNumber}: ${ev.reason}`, { orderId: target.id });
}

function postPass(run: RunState, scenario: Scenario) {
  // A skipped forward is only harmless if the order arrived some other way.
  for (const r of run.results) {
    if (r.outcome !== 'ignored_forward') continue;
    const ev = scenario.events.find((e) => e.id === r.eventId);
    if (!ev || ev.type !== 'email') continue;
    const doc = poDocOf(emailById(ev.messageId));
    if (!doc) continue;
    const exists = run.orders.some((o) => o.poNumber === doc.poNumber && o.customerId === doc.customerId);
    if (!exists) {
      r.warnings.push(
        `This was the only copy of ${customerById(doc.customerId).name}'s PO ${doc.poNumber} that reached orders@. The order was never recorded.`,
      );
    }
  }
}

export function getScenario(id: ScenarioId): Scenario {
  return scenarios[id];
}

export function runScenario(design: Design, scenarioId: ScenarioId, runNumber = 1): RunState {
  const scenario = getScenario(scenarioId);
  const run: RunState = {
    scenarioId,
    runNumber,
    designVersion: design.version,
    designKey: processingKey(design),
    startedAt: scenario.now,
    orders: [],
    reviews: [],
    slack: [],
    outbound: [],
    results: [],
    actions: [],
    seq: 0,
  };
  const events = [...scenario.events].sort((a, b) => minutesOf(eventAt(a)) - minutesOf(eventAt(b)));
  for (const ev of events) run.results.push(processEvent(run, design, scenario, ev));
  postPass(run, scenario);
  return run;
}

// ------------------------------------------------------------------ operator actions

export class ActionError extends Error {}

function can(d: Design, role: Role, cap: Design['permissions'][Role][number]) {
  return d.permissions[role].includes(cap);
}

function log(run: RunState, role: Role, text: string) {
  run.actions.push({ at: getScenario(run.scenarioId).now, role, text });
}

export function approveReview(run0: RunState, d: Design, reviewId: string, role: Role = 'operator'): RunState {
  if (!can(d, role, 'approve_reviews')) throw new ActionError(`The ${role} role can't approve reviews in this workspace.`);
  const run = structuredClone(run0);
  const scenario = getScenario(run.scenarioId);
  const item = run.reviews.find((r) => r.id === reviewId);
  if (!item) throw new ActionError('That review item no longer exists.');
  if (item.status !== 'open') return run0; // approving twice changes nothing
  const order = run.orders.find((o) => o.id === item.orderId)!;
  item.status = 'approved';
  item.resolvedAt = scenario.now;

  if (item.kind === 'revision' && item.proposedLines) {
    const before = orderTotal(order);
    const change = lineChangeText(order.lines, item.proposedLines);
    order.lines = structuredClone(item.proposedLines);
    order.versions.push({ at: scenario.now, messageId: item.messageId, lines: structuredClone(order.lines), note: 'Revision approved' });
    item.resolution = `Approved: ${change} (${money(before)} → ${money(orderTotal(order))}).`;
    if (order.status === 'active') notify(run, d, scenario, 'order_updated', order, { eventId: item.eventId, at: scenario.now, change });
    log(run, role, `Approved the change to PO ${order.poNumber}: ${change}. Total ${money(before)} → ${money(orderTotal(order))}.`);
    return run;
  }
  if (item.kind === 'delivery_question') {
    run.outbound.push({
      id: nextId(run, 'x'),
      to: emailById(item.messageId!).from.email,
      at: scenario.now,
      subject: `Re: ${emailById(item.messageId!).subject}`,
      body: item.draftReply ?? '',
      sentBy: 'person',
      eventId: item.eventId,
    });
    item.resolution = 'Reply sent by a person, without promising a date.';
    log(run, role, `Sent the drafted reply about PO ${order.poNumber}.`);
    return run;
  }
  item.resolution = item.kind === 'possible_duplicate' ? 'Approved as a separate order.' : 'Approved.';
  if (order.status === 'needs_review' && openBlocking(run, order.id).length === 0) {
    order.status = 'active';
    order.reviewReason = undefined;
    const posted = run.slack.some((p) => p.orderId === order.id && p.kind === 'new_order');
    if (!posted) notify(run, d, scenario, 'new_order', order, { eventId: item.eventId, at: scenario.now });
  }
  log(run, role, `Approved PO ${order.poNumber} (${customerName(order)}): ${item.reason}`);
  return run;
}

export function rejectReview(run0: RunState, d: Design, reviewId: string, role: Role = 'operator'): RunState {
  if (!can(d, role, 'approve_reviews')) throw new ActionError(`The ${role} role can't resolve reviews in this workspace.`);
  const run = structuredClone(run0);
  const scenario = getScenario(run.scenarioId);
  const item = run.reviews.find((r) => r.id === reviewId);
  if (!item) throw new ActionError('That review item no longer exists.');
  if (item.status !== 'open') return run0;
  const order = run.orders.find((o) => o.id === item.orderId)!;
  item.status = 'rejected';
  item.resolvedAt = scenario.now;
  if (item.kind === 'revision') {
    item.resolution = 'Rejected the change. The order keeps its current lines.';
    log(run, role, `Rejected the change to PO ${order.poNumber}.`);
    return run;
  }
  if (item.kind === 'delivery_question') {
    item.resolution = 'Closed without sending the draft.';
    log(run, role, `Closed the delivery question on PO ${order.poNumber} without replying.`);
    return run;
  }
  order.status = 'rejected';
  for (const r of run.reviews) {
    if (r.orderId === order.id && r.status === 'open' && BLOCKING.includes(r.kind)) {
      r.status = 'rejected';
      r.resolvedAt = scenario.now;
    }
  }
  const original = run.orders.find(
    (o) => o.id !== order.id && o.poNumber === order.poNumber && o.customerId === order.customerId && o.status !== 'rejected',
  );
  if (original) {
    for (const m of order.messageIds) if (!original.messageIds.includes(m)) original.messageIds.push(m);
    item.resolution = `Rejected as a copy. The email is kept on the original PO ${order.poNumber}.`;
  } else {
    item.resolution = 'Rejected.';
  }
  log(run, role, `Rejected PO ${order.poNumber} (${customerName(order)}): ${item.reason}`);
  return run;
}

export function editLine(
  run0: RunState,
  d: Design,
  orderId: string,
  lineIdx: number,
  field: 'qty' | 'unitPrice',
  value: number,
  role: Role = 'operator',
): RunState {
  if (!can(d, role, 'edit_orders')) throw new ActionError(`The ${role} role can't edit orders in this workspace.`);
  if (!Number.isFinite(value) || value < 0 || value > 100000) throw new ActionError('Enter a number between 0 and 100,000.');
  const run = structuredClone(run0);
  const order = run.orders.find((o) => o.id === orderId);
  if (!order || !order.lines[lineIdx]) throw new ActionError('That line no longer exists.');
  const line = order.lines[lineIdx];
  const before = field === 'qty' ? String(line.qty) : money(line.unitPrice);
  if (field === 'qty') line.qty = Math.round(value);
  else line.unitPrice = Math.round(value);
  const after = field === 'qty' ? String(line.qty) : money(line.unitPrice);
  log(run, role, `Edited PO ${order.poNumber} line ${lineIdx + 1} ${field === 'qty' ? 'quantity' : 'price'}: ${before} → ${after}.`);
  return run;
}

export function editManual(run0: RunState, orderId: string, fieldId: string, value: string, role: Role = 'operator'): RunState {
  const run = structuredClone(run0);
  const order = run.orders.find((o) => o.id === orderId);
  if (!order) throw new ActionError('That order no longer exists.');
  order.manual[fieldId] = value.slice(0, 200);
  log(run, role, `Updated a field on PO ${order.poNumber}.`);
  return run;
}

export function retryPost(run0: RunState, postId: string, role: Role = 'operator'): RunState {
  const run = structuredClone(run0);
  const post = run.slack.find((p) => p.id === postId);
  if (!post) throw new ActionError('That Slack post no longer exists.');
  if (post.status === 'sent') return run0;
  post.status = 'sent';
  post.attempts += 1;
  post.error = undefined;
  log(run, role, `Retried the Slack post to ${post.channel}. It went through on attempt ${post.attempts}.`);
  return run;
}

export function reprocessEvent(run0: RunState, d: Design, eventId: string, role: Role = 'operator'): RunState {
  const run = structuredClone(run0);
  const scenario = getScenario(run.scenarioId);
  const ev = scenario.events.find((e) => e.id === eventId);
  if (!ev || ev.type !== 'email') throw new ActionError('Only emails can be reprocessed.');
  const res = processEmail(run, d, scenario, ev, true);
  res.label = `${ev.label} (reprocessed)`;
  if (res.outcome !== 'reprocessed' && res.outcome !== 'attached_copy') res.text = `Reprocessed: ${res.text}`;
  run.results.push(res);
  log(run, role, `Reprocessed “${ev.label}”. ${res.text}`);
  return run;
}

export function sendDigest(run0: RunState, d: Design, role: Role = 'manager'): RunState {
  const rules = d.notifications.filter((n) => n.trigger === 'daily_digest');
  if (!rules.length) throw new ActionError('There is no digest rule in this workspace yet. Ask the builder for one.');
  if (!can(d, role, 'send_digest')) throw new ActionError(`The ${role} role can't send the digest.`);
  const run = structuredClone(run0);
  const scenario = getScenario(run.scenarioId);
  const caps = capabilities(d);
  const stuck = stuckOrders(run, scenario.now);
  for (const rule of rules) {
    const lines =
      stuck.length === 0
        ? ['Nothing is stuck.']
        : stuck.flatMap(({ order, reason, since }) => {
            const l = contextLine(rule, order, caps, { reason, since, now: scenario.now });
            return l.length ? [`• ${l.join(' — ')}`] : ['• (an order)'];
          });
    run.slack.push({
      id: nextId(run, 's'),
      channel: rule.channel,
      at: scenario.now,
      ruleId: rule.id,
      kind: 'digest',
      title: rule.mention ? `${rule.mention} ${POST_TITLES.digest}` : POST_TITLES.digest,
      lines: [`${stuck.length} order${stuck.length === 1 ? '' : 's'} need attention`, ...lines],
      includes: rule.includes,
      status: 'sent',
      attempts: 1,
    });
  }
  log(run, role, `Sent the “what's stuck” digest to ${rules.map((r) => r.channel).join(', ')}.`);
  return run;
}

// ------------------------------------------------------------------ queries

export interface StuckEntry {
  order: Order;
  reason: string;
  since: string;
}

export function stuckOrders(run: RunState, now: string): StuckEntry[] {
  const out: StuckEntry[] = [];
  for (const o of run.orders) {
    if (o.status === 'rejected' || o.status === 'shipped') continue;
    const open = run.reviews.filter((r) => r.orderId === o.id && r.status === 'open');
    const failed = run.slack.some((p) => p.orderId === o.id && p.kind === 'new_order' && p.status === 'failed') &&
      !run.slack.some((p) => p.orderId === o.id && p.kind === 'new_order' && p.status === 'sent');
    if (o.status === 'on_hold') out.push({ order: o, reason: o.holdReason ?? 'On hold', since: o.receivedAt });
    else if (open.length) out.push({ order: o, reason: open.map((r) => r.reason).join(' '), since: open[0].createdAt });
    else if (o.status === 'needs_review') out.push({ order: o, reason: o.reviewReason ?? 'Needs review', since: o.receivedAt });
    else if (failed) out.push({ order: o, reason: 'The warehouse was never told about this order (Slack post failed).', since: o.receivedAt });
  }
  return out.sort((a, b) => minutesOf(a.since) - minutesOf(b.since));
  void now;
}

export function viewOrders(run: RunState, view: Pick<View, 'filter' | 'sort'>, now: string): Order[] {
  const stuckIds = new Set(stuckOrders(run, now).map((s) => s.order.id));
  const openReview = new Set(run.reviews.filter((r) => r.status === 'open').map((r) => r.orderId));
  let rows = run.orders.filter((o) => {
    switch (view.filter) {
      case 'all':
        return true;
      case 'active':
        return o.status === 'active';
      case 'needs_attention':
        return stuckIds.has(o.id);
      case 'needs_review':
        return o.status === 'needs_review' || openReview.has(o.id);
      case 'on_hold':
        return o.status === 'on_hold';
      case 'shipped':
        return o.status === 'shipped';
    }
  });
  rows = [...rows].sort((a, b) => {
    if (view.sort === 'largest_first') return orderTotal(b) - orderTotal(a);
    const diff = minutesOf(a.receivedAt) - minutesOf(b.receivedAt);
    return view.sort === 'oldest_first' ? diff : -diff;
  });
  return rows;
}

export function reviewQueue(run: RunState, d: Design): ReviewItem[] {
  const open = run.reviews.filter((r) => r.status === 'open');
  return open.sort((a, b) => {
    if (d.reviewQueue.sort === 'largest_first') {
      const oa = run.orders.find((o) => o.id === a.orderId)!;
      const ob = run.orders.find((o) => o.id === b.orderId)!;
      return orderTotal(ob) - orderTotal(oa);
    }
    const diff = minutesOf(a.createdAt) - minutesOf(b.createdAt);
    return d.reviewQueue.sort === 'oldest_first' ? diff : -diff;
  });
}

export function activeOrders(run: RunState) {
  return run.orders.filter((o) => o.status === 'active');
}

export function activeTotal(run: RunState) {
  return activeOrders(run).reduce((s, o) => s + orderTotal(o), 0);
}

/** Answer "how many units of SKU are ordered but not shipped?" using only what the model records. */
export function outstandingUnits(run: RunState, d: Design, sku: string) {
  const caps = capabilities(d);
  if (!caps.recordsProduct || !caps.recordsQuantity) {
    return {
      answer: null as number | null,
      rows: [] as { order: Order; qty: number }[],
      problem: caps.recordsProduct
        ? "Your model doesn't record quantities, so it can't count units."
        : "Your model doesn't record which product was ordered, so it can't answer this.",
    };
  }
  const rows: { order: Order; qty: number }[] = [];
  for (const o of run.orders) {
    if (o.status === 'shipped' || o.status === 'rejected') continue;
    const qty = o.lines.filter((l) => l.sku === sku).reduce((s, l) => s + l.qty, 0);
    if (qty) rows.push({ order: o, qty });
  }
  return { answer: rows.reduce((s, r) => s + r.qty, 0), rows, problem: undefined as string | undefined };
}

// ------------------------------------------------------------------ summaries

export function summarize(run: RunState, designNote: string): RunSummary {
  return {
    runNumber: run.runNumber,
    at: run.startedAt,
    scenarioId: run.scenarioId,
    designVersion: run.designVersion,
    designNote,
    activeOrders: activeOrders(run).length,
    activeTotal: activeTotal(run),
    openReviews: run.reviews.filter((r) => r.status === 'open').length,
    results: run.results.map((r) => ({ eventId: r.eventId, label: r.label, outcome: r.outcome, text: r.text })),
  };
}

export interface RunDiff {
  headline: string;
  changes: { label: string; before: string; after: string }[];
}

export function compareRuns(prev: RunSummary, next: RunSummary): RunDiff {
  const fmt = (s: RunSummary) =>
    `${s.activeOrders} active order${s.activeOrders === 1 ? '' : 's'} (${money(s.activeTotal)})${s.openReviews ? `, ${s.openReviews} waiting for review` : ''}`;
  const headline =
    fmt(prev) === fmt(next) ? `Same result as run ${prev.runNumber}: ${fmt(next)}.` : `Run ${prev.runNumber}: ${fmt(prev)}. Run ${next.runNumber}: ${fmt(next)}.`;
  const changes: RunDiff['changes'] = [];
  for (const r of next.results) {
    const p = prev.results.find((x) => x.eventId === r.eventId);
    if (!p) continue;
    if (p.text !== r.text) changes.push({ label: r.label, before: p.text, after: r.text });
  }
  return { headline, changes };
}
