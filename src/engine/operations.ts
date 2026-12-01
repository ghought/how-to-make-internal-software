// The bounded set of changes the builder can make to a workspace design.
// Natural-language requests (live AI or guided suggestions) become a list of these
// operations. They are validated, then applied atomically. Nothing else can change a design.

import { z } from 'zod';
import {
  AI_ACTIONS,
  BINDINGS,
  NOTIFICATION_CONTEXT,
  type Binding,
  type Design,
  type Field,
  type Table,
  type TableRole,
} from './types';

const tableRole = z.enum(['orders', 'line_items', 'customers', 'products']);
const fieldType = z.enum(['text', 'number', 'money', 'date', 'status', 'link', 'document']);
const binding = z.enum(BINDINGS);
const name = z.string().trim().min(1).max(40);
const ref = z.string().trim().min(1).max(60);
const filter = z.enum(['all', 'active', 'needs_attention', 'needs_review', 'on_hold', 'shipped']);
const sort = z.enum(['oldest_first', 'newest_first', 'largest_first']);
const audience = z.enum(['operator', 'manager', 'everyone']);
const trigger = z.enum(['order_active', 'needs_attention', 'daily_digest', 'delivery_question']);
const channel = z
  .string()
  .trim()
  .regex(/^#?[a-z0-9-]{2,30}$/i, 'Channel names look like #orders')
  .transform((c) => (c.startsWith('#') ? c.toLowerCase() : `#${c.toLowerCase()}`));

const fieldSpec = z.object({
  name,
  type: fieldType,
  binding: binding.optional(),
  linkTo: ref.optional(),
});

export const operationSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('add_table'), name, role: tableRole, fields: z.array(fieldSpec).max(12).optional() }),
  z.object({ op: z.literal('rename_table'), table: ref, name }),
  z.object({ op: z.literal('add_field'), table: ref, field: fieldSpec }),
  z.object({ op: z.literal('remove_field'), table: ref, field: ref }),
  z.object({ op: z.literal('rename_field'), table: ref, field: ref, name }),
  z.object({ op: z.literal('move_field'), field: ref, from: ref, to: ref }),
  z.object({
    op: z.literal('set_identity'),
    parts: z.array(z.enum(['po_number', 'customer', 'sender'])).min(1).max(3),
  }),
  z.object({ op: z.literal('set_duplicate_policy'), policy: z.enum(['create_new', 'ignore', 'review']) }),
  z.object({ op: z.literal('set_change_policy'), policy: z.enum(['create_new', 'discard', 'apply', 'review']) }),
  z.object({ op: z.literal('set_forward_policy'), policy: z.enum(['process', 'ignore']) }),
  z.object({
    op: z.literal('set_check'),
    check: z.enum(['price_matches_catalog', 'quantity_usual']),
    enabled: z.boolean(),
  }),
  z.object({ op: z.literal('set_ai_permission'), action: z.enum(AI_ACTIONS), mode: z.enum(['auto', 'review']) }),
  z.object({ op: z.literal('set_review_queue'), sort }),
  z.object({ op: z.literal('set_source_document'), display: z.enum(['beside', 'link']) }),
  z.object({ op: z.literal('add_view'), name, filter, sort, audience }),
  z.object({
    op: z.literal('update_view'),
    view: ref,
    name: name.optional(),
    filter: filter.optional(),
    sort: sort.optional(),
    audience: audience.optional(),
  }),
  z.object({ op: z.literal('remove_view'), view: ref }),
  z.object({
    op: z.literal('add_notification'),
    trigger,
    channel,
    includes: z.array(z.enum(NOTIFICATION_CONTEXT)).min(1).max(8),
    mention: z.string().trim().max(30).optional(),
  }),
  z.object({
    op: z.literal('update_notification'),
    notification: ref,
    trigger: trigger.optional(),
    channel: channel.optional(),
    includes: z.array(z.enum(NOTIFICATION_CONTEXT)).min(1).max(8).optional(),
    mention: z.string().trim().max(30).optional(),
  }),
  z.object({ op: z.literal('remove_notification'), notification: ref }),
  z.object({
    op: z.literal('set_role_permission'),
    role: z.enum(['operator', 'manager']),
    capability: z.enum(['approve_reviews', 'edit_orders', 'see_review_queue', 'send_digest']),
    allowed: z.boolean(),
  }),
]);

export type Operation = z.infer<typeof operationSchema>;
export const operationListSchema = z.array(operationSchema).min(1).max(16);

export class OperationError extends Error {}

// Which bindings make sense on which kind of table.
export const ROLE_BINDINGS: Record<TableRole, Binding[]> = {
  orders: [
    'po_number',
    'customer',
    'order_total',
    'status',
    'received_at',
    'requested_delivery',
    'source_document',
    'messages',
    'review_reason',
    'sku',
    'product',
    'quantity',
    'unit_price',
  ],
  line_items: ['order', 'sku', 'product', 'quantity', 'unit_price', 'line_total'],
  customers: ['customer_name', 'email_domain', 'account_code'],
  products: ['sku', 'product', 'list_price'],
};

export const ROLE_LABEL: Record<TableRole, string> = {
  orders: 'orders',
  line_items: 'line items',
  customers: 'customers',
  products: 'products',
};

function norm(s: string) {
  return s.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function findTable(design: Design, r: string): Table | undefined {
  const n = norm(r);
  return (
    design.model.tables.find((t) => t.id === r) ??
    design.model.tables.find((t) => norm(t.name) === n) ??
    design.model.tables.find((t) => norm(t.role) === n || norm(ROLE_LABEL[t.role]) === n) ??
    design.model.tables.find((t) => norm(t.name).replace(/s$/, '') === n.replace(/s$/, ''))
  );
}

function needTable(design: Design, r: string): Table {
  const t = findTable(design, r);
  if (!t) {
    const names = design.model.tables.map((x) => x.name).join(', ');
    throw new OperationError(`There's no table called "${r}". This workspace has: ${names}.`);
  }
  return t;
}

export function findField(table: Table, r: string): Field | undefined {
  const n = norm(r);
  return (
    table.fields.find((f) => f.id === r) ??
    table.fields.find((f) => norm(f.name) === n) ??
    table.fields.find((f) => f.binding && norm(f.binding) === n)
  );
}

function needField(table: Table, r: string): Field {
  const f = findField(table, r);
  if (!f) throw new OperationError(`${table.name} has no field called "${r}".`);
  return f;
}

function slug(s: string) {
  return norm(s).replace(/ /g, '-').slice(0, 24) || 'x';
}

function uniqueId(prefix: string, base: string, taken: Set<string>) {
  let id = `${prefix}-${slug(base)}`;
  let i = 2;
  while (taken.has(id)) id = `${prefix}-${slug(base)}-${i++}`;
  return id;
}

function allFieldIds(design: Design) {
  return new Set(design.model.tables.flatMap((t) => t.fields.map((f) => f.id)));
}

function buildField(design: Design, table: Table, spec: z.infer<typeof fieldSpec>): Field {
  if (findField(table, spec.name) && norm(findField(table, spec.name)!.name) === norm(spec.name)) {
    throw new OperationError(`${table.name} already has a field called "${spec.name}".`);
  }
  if (spec.binding) {
    if (!ROLE_BINDINGS[table.role].includes(spec.binding)) {
      throw new OperationError(
        `A ${ROLE_LABEL[table.role]} table can't hold "${spec.binding.replace(/_/g, ' ')}". It belongs on another table.`,
      );
    }
    if (table.fields.some((f) => f.binding === spec.binding)) {
      throw new OperationError(`${table.name} already records ${spec.binding.replace(/_/g, ' ')}.`);
    }
  }
  const field: Field = {
    id: uniqueId('f', `${table.name}-${spec.name}`, allFieldIds(design)),
    name: spec.name,
    type: spec.type,
    binding: spec.binding,
  };
  if (spec.type === 'link') {
    if (!spec.linkTo) throw new OperationError(`A link field needs to say which table it links to.`);
    const target = needTable(design, spec.linkTo);
    if (target.id === table.id) throw new OperationError(`A table can't link to itself here.`);
    field.linkTo = target.id;
    if (spec.binding === 'order' && target.role !== 'orders') {
      throw new OperationError(`An "order" link has to point at the Orders table.`);
    }
    if (spec.binding === 'customer' && target.role !== 'customers') {
      throw new OperationError(`A customer link has to point at a Customers table.`);
    }
  } else if (spec.binding === 'order') {
    throw new OperationError(`To connect line items to orders, make "${spec.name}" a link field.`);
  }
  return field;
}

/** Apply one operation in place. Throws OperationError with a plain-English reason. */
function applyOne(design: Design, op: Operation): string {
  switch (op.op) {
    case 'add_table': {
      if (findTable(design, op.name) && norm(findTable(design, op.name)!.name) === norm(op.name)) {
        throw new OperationError(`There's already a table called "${op.name}".`);
      }
      if (op.role === 'orders') throw new OperationError(`This workspace already has an Orders table.`);
      if (design.model.tables.some((t) => t.role === op.role)) {
        const existing = design.model.tables.find((t) => t.role === op.role)!;
        throw new OperationError(`"${existing.name}" already holds ${ROLE_LABEL[op.role]}.`);
      }
      if (design.model.tables.length >= 6) throw new OperationError(`This workspace is limited to six tables.`);
      const taken = new Set(design.model.tables.map((t) => t.id));
      const table: Table = { id: uniqueId('t', op.name, taken), name: op.name, role: op.role, fields: [] };
      design.model.tables.push(table);
      for (const spec of op.fields ?? []) table.fields.push(buildField(design, table, spec));
      const fieldNames = table.fields.map((f) => f.name).join(', ');
      return `Added a ${op.name} table${fieldNames ? ` with ${fieldNames}` : ''}.`;
    }
    case 'rename_table': {
      const t = needTable(design, op.table);
      const old = t.name;
      t.name = op.name;
      return `Renamed ${old} to ${op.name}.`;
    }
    case 'add_field': {
      const t = needTable(design, op.table);
      if (t.fields.length >= 14) throw new OperationError(`${t.name} already has the maximum of 14 fields.`);
      const f = buildField(design, t, op.field);
      t.fields.push(f);
      const target = f.linkTo ? design.model.tables.find((x) => x.id === f.linkTo)?.name : undefined;
      return `Added "${f.name}" to ${t.name}${target ? `, linked to ${target}` : ''}.`;
    }
    case 'remove_field': {
      const t = needTable(design, op.table);
      const f = needField(t, op.field);
      if (t.role === 'orders' && f.binding === 'po_number' && design.rules.identity.includes('po_number')) {
        throw new OperationError(
          `Your tracker recognizes orders by PO number, so it needs that field. Change how orders are identified first.`,
        );
      }
      t.fields = t.fields.filter((x) => x.id !== f.id);
      return `Removed "${f.name}" from ${t.name}.`;
    }
    case 'rename_field': {
      const t = needTable(design, op.table);
      const f = needField(t, op.field);
      const old = f.name;
      f.name = op.name;
      return `Renamed "${old}" to "${op.name}" in ${t.name}.`;
    }
    case 'move_field': {
      const from = needTable(design, op.from);
      const to = needTable(design, op.to);
      const f = needField(from, op.field);
      if (f.binding && !ROLE_BINDINGS[to.role].includes(f.binding)) {
        throw new OperationError(`"${f.name}" can't live on ${to.name}.`);
      }
      if (f.binding && to.fields.some((x) => x.binding === f.binding)) {
        // Already there: just remove from the source.
        from.fields = from.fields.filter((x) => x.id !== f.id);
        return `Removed "${f.name}" from ${from.name}; ${to.name} already records it.`;
      }
      from.fields = from.fields.filter((x) => x.id !== f.id);
      to.fields.push(f);
      return `Moved "${f.name}" from ${from.name} to ${to.name}.`;
    }
    case 'set_identity': {
      const parts = [...new Set(op.parts)];
      design.rules.identity = parts;
      const label = parts.map((p) => (p === 'po_number' ? 'PO number' : p === 'customer' ? 'customer' : 'sender')).join(' + ');
      return `Orders are now recognized by ${label}.`;
    }
    case 'set_duplicate_policy': {
      design.rules.duplicates = op.policy;
      return {
        create_new: 'An exact copy of an order now creates another order.',
        ignore: 'An exact copy of an existing order is now attached to that order instead of creating a new one.',
        review: 'A possible copy of an existing order now waits for a person to decide.',
      }[op.policy];
    }
    case 'set_change_policy': {
      design.rules.changes = op.policy;
      return {
        create_new: 'A changed PO with a known PO number now creates another order.',
        discard: 'Any later email for a PO you already have is now skipped, even if the quantities changed.',
        apply: 'A revised PO now updates the existing order automatically, keeping the earlier version in its history.',
        review: 'A revised PO now goes to the review queue. The order keeps its current quantities until someone approves.',
      }[op.policy];
    }
    case 'set_forward_policy': {
      design.rules.forwards = op.policy;
      return op.policy === 'ignore'
        ? 'Emails forwarded by Fernhill staff are now skipped entirely.'
        : 'Emails forwarded by Fernhill staff are now processed like any other order email.';
    }
    case 'set_check': {
      const set = new Set(design.rules.checks);
      if (op.enabled) set.add(op.check);
      else set.delete(op.check);
      design.rules.checks = [...set];
      const label = op.check === 'price_matches_catalog' ? 'prices that differ from the catalog' : 'unusually large quantities';
      return op.enabled ? `Orders with ${label} now go to review.` : `Stopped checking for ${label}.`;
    }
    case 'set_ai_permission': {
      design.ai[op.action] = op.mode;
      const label = {
        create_orders: 'create orders from clean purchase orders',
        use_uncertain_values: "use values it isn't sure it read correctly",
        match_unknown_sku: 'match unknown product codes to catalog items',
        promise_delivery: 'answer delivery-date requests',
      }[op.action];
      return op.mode === 'auto' ? `AI may now ${label} on its own.` : `AI now asks a person before it can ${label}.`;
    }
    case 'set_review_queue': {
      design.reviewQueue.sort = op.sort;
      return `The review queue now shows ${op.sort === 'oldest_first' ? 'oldest first' : op.sort === 'newest_first' ? 'newest first' : 'largest orders first'}.`;
    }
    case 'set_source_document': {
      design.recordLayout.sourceDocument = op.display;
      return op.display === 'beside'
        ? 'Each order now shows the original PDF beside its fields.'
        : 'Orders now link to the original PDF instead of showing it.';
    }
    case 'add_view': {
      if (design.views.length >= 8) throw new OperationError('This workspace is limited to eight saved views.');
      if (design.views.some((v) => norm(v.name) === norm(op.name))) {
        throw new OperationError(`There's already a view called "${op.name}".`);
      }
      const taken = new Set(design.views.map((v) => v.id));
      design.views.push({ id: uniqueId('v', op.name, taken), name: op.name, filter: op.filter, sort: op.sort, audience: op.audience });
      return `Saved a view called "${op.name}".`;
    }
    case 'update_view': {
      const v = design.views.find((x) => x.id === op.view || norm(x.name) === norm(op.view));
      if (!v) throw new OperationError(`There's no saved view called "${op.view}".`);
      if (op.name) v.name = op.name;
      if (op.filter) v.filter = op.filter;
      if (op.sort) v.sort = op.sort;
      if (op.audience) v.audience = op.audience;
      return `Updated the "${v.name}" view.`;
    }
    case 'remove_view': {
      const v = design.views.find((x) => x.id === op.view || norm(x.name) === norm(op.view));
      if (!v) throw new OperationError(`There's no saved view called "${op.view}".`);
      design.views = design.views.filter((x) => x.id !== v.id);
      return `Removed the "${v.name}" view.`;
    }
    case 'add_notification': {
      if (design.notifications.length >= 6) throw new OperationError('This workspace is limited to six Slack rules.');
      const taken = new Set(design.notifications.map((n) => n.id));
      design.notifications.push({
        id: uniqueId('n', `${op.trigger}-${op.channel}`, taken),
        trigger: op.trigger,
        channel: op.channel,
        includes: [...new Set(op.includes)],
        mention: op.mention,
      });
      return `Added a Slack rule: ${triggerLabel(op.trigger)} → ${op.channel}.`;
    }
    case 'update_notification': {
      const n = findNotification(design, op.notification);
      if (op.trigger) n.trigger = op.trigger;
      if (op.channel) n.channel = op.channel;
      if (op.includes) n.includes = [...new Set(op.includes)];
      if (op.mention !== undefined) n.mention = op.mention || undefined;
      return `Updated the Slack rule for ${n.channel}.`;
    }
    case 'remove_notification': {
      const n = findNotification(design, op.notification);
      design.notifications = design.notifications.filter((x) => x.id !== n.id);
      return `Removed the Slack rule for ${n.channel}.`;
    }
    case 'set_role_permission': {
      const caps = new Set(design.permissions[op.role]);
      if (op.allowed) caps.add(op.capability);
      else caps.delete(op.capability);
      design.permissions[op.role] = [...caps];
      return `${op.role === 'operator' ? 'The order desk' : 'The manager'} ${op.allowed ? 'can now' : 'can no longer'} ${op.capability.replace(/_/g, ' ')}.`;
    }
  }
}

export function triggerLabel(t: string) {
  return (
    {
      order_active: 'when an order is ready to pick',
      needs_attention: 'when an order needs attention',
      daily_digest: 'a digest of what’s stuck',
      delivery_question: 'when a customer asks for a delivery date',
    } as Record<string, string>
  )[t] ?? t;
}

function findNotification(design: Design, r: string) {
  const n =
    design.notifications.find((x) => x.id === r) ??
    design.notifications.find((x) => x.channel === (r.startsWith('#') ? r : `#${r}`)) ??
    design.notifications.find((x) => x.trigger === r);
  if (!n) throw new OperationError(`There's no Slack rule matching "${r}".`);
  return n;
}

export interface ApplyResult {
  design: Design;
  descriptions: string[];
}

/**
 * Validate and apply a list of operations atomically.
 * Either every operation applies and a new design is returned, or nothing changes.
 */
export function applyOperations(design: Design, raw: unknown): ApplyResult {
  const parsed = operationListSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new OperationError(`That change isn't in a shape this workspace understands (${issue.path.join('.')}: ${issue.message}).`);
  }
  const next: Design = structuredClone(design);
  const descriptions: string[] = [];
  for (const op of parsed.data) descriptions.push(applyOne(next, op));
  validateDesign(next);
  next.version = design.version + 1;
  return { design: next, descriptions };
}

/** Invariants that must hold after any change. */
export function validateDesign(d: Design) {
  const orders = d.model.tables.filter((t) => t.role === 'orders');
  if (orders.length !== 1) throw new OperationError('The workspace needs exactly one Orders table.');
  for (const t of d.model.tables) {
    for (const f of t.fields) {
      if (f.type === 'link' && !d.model.tables.some((x) => x.id === f.linkTo)) {
        throw new OperationError(`"${f.name}" in ${t.name} links to a table that no longer exists.`);
      }
    }
  }
  if (d.rules.identity.length === 0) throw new OperationError('Orders need at least one thing that identifies them.');
}

/** A compact description of the design for the AI builder prompt and the export. */
export function describeDesign(d: Design) {
  return {
    tables: d.model.tables.map((t) => ({
      name: t.name,
      role: t.role,
      fields: t.fields.map((f) => ({
        name: f.name,
        type: f.type,
        binding: f.binding,
        linkTo: f.linkTo ? d.model.tables.find((x) => x.id === f.linkTo)?.name : undefined,
      })),
    })),
    rules: d.rules,
    ai: d.ai,
    reviewQueue: d.reviewQueue,
    recordLayout: d.recordLayout,
    views: d.views.map(({ name, filter, sort, audience }) => ({ name, filter, sort, audience })),
    notifications: d.notifications.map(({ trigger, channel, includes, mention }) => ({ trigger, channel, includes, mention })),
    permissions: d.permissions,
  };
}
