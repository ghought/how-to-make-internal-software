// "How I'd build it" as concrete workspace operations. Adopting the reference approach applies
// these through the same validated path as any builder request, so it can be undone.

import { seedDesign } from '../../content/case/seed-workspace';
import type { Operation } from '../engine/operations';
import type { Design } from '../engine/types';

export function reference(lesson: number, design: Design = seedDesign()): Operation[] {
  switch (lesson) {
    case 2:
      return referenceModel(design);
    case 3:
      return [
        { op: 'set_duplicate_policy', policy: 'ignore' },
        { op: 'set_change_policy', policy: 'review' },
        { op: 'set_source_document', display: 'beside' },
        { op: 'set_review_queue', sort: 'oldest_first' },
      ];
    case 4: {
      const ops: Operation[] = [{ op: 'set_review_queue', sort: 'oldest_first' }];
      if (!design.views.some((v) => v.name === 'What’s stuck')) {
        ops.push({ op: 'add_view', name: 'What’s stuck', filter: 'needs_attention', sort: 'oldest_first', audience: 'manager' });
      }
      if (!design.notifications.some((n) => n.trigger === 'needs_attention')) {
        ops.push({
          op: 'add_notification',
          trigger: 'needs_attention',
          channel: '#orders',
          includes: ['customer', 'po_number', 'reason', 'age', 'link'],
        });
      }
      ops.push({ op: 'set_source_document', display: 'beside' });
      return ops;
    }
    case 5:
      return [
        { op: 'set_ai_permission', action: 'create_orders', mode: 'auto' },
        { op: 'set_ai_permission', action: 'use_uncertain_values', mode: 'review' },
        { op: 'set_ai_permission', action: 'match_unknown_sku', mode: 'review' },
        { op: 'set_ai_permission', action: 'promise_delivery', mode: 'review' },
        { op: 'set_check', check: 'price_matches_catalog', enabled: true },
      ];
    case 6: {
      const ops: Operation[] = [
        { op: 'set_duplicate_policy', policy: 'ignore' },
        { op: 'set_forward_policy', policy: 'process' },
      ];
      if (design.rules.changes === 'create_new' || design.rules.changes === 'discard') {
        ops.push({ op: 'set_change_policy', policy: 'review' });
      }
      if (!design.rules.identity.includes('customer') || design.rules.identity.includes('sender')) {
        ops.push({ op: 'set_identity', parts: ['customer', 'po_number'] });
      }
      return ops;
    }
    default:
      return [];
  }
}

/** Customers + line items, computed against the current design so it works from any starting point. */
function referenceModel(d: Design): Operation[] {
  return [...customerOps(d), ...lineItemOps(d), ...identityOps(d)];
}

export function identityOps(d: Design): Operation[] {
  if (!d.rules.identity.includes('customer') || d.rules.identity.includes('sender')) {
    return [{ op: 'set_identity', parts: ['customer', 'po_number'] }];
  }
  return [];
}

export function customerOps(d: Design): Operation[] {
  const ops: Operation[] = [];
  const orders = d.model.tables.find((t) => t.role === 'orders')!;
  const customers = d.model.tables.find((t) => t.role === 'customers');
  const customersName = customers?.name ?? 'Customers';

  if (!customers) {
    ops.push({
      op: 'add_table',
      name: 'Customers',
      role: 'customers',
      fields: [
        { name: 'Name', type: 'text', binding: 'customer_name' },
        { name: 'Email domain', type: 'text', binding: 'email_domain' },
        { name: 'Account', type: 'text', binding: 'account_code' },
      ],
    });
  }
  const custField = orders.fields.find((f) => f.binding === 'customer');
  const linked = custField?.type === 'link' && custField.linkTo === customers?.id && customers;
  if (!linked) {
    if (custField) ops.push({ op: 'remove_field', table: orders.name, field: custField.name });
    ops.push({
      op: 'add_field',
      table: orders.name,
      field: { name: 'Customer', type: 'link', binding: 'customer', linkTo: customersName },
    });
  }
  return ops;
}

export function lineItemOps(d: Design): Operation[] {
  const ops: Operation[] = [];
  const orders = d.model.tables.find((t) => t.role === 'orders')!;
  const lineItems = d.model.tables.find((t) => t.role === 'line_items');
  const lineItemsName = lineItems?.name ?? 'Line items';
  if (!lineItems) {
    ops.push({
      op: 'add_table',
      name: 'Line items',
      role: 'line_items',
      fields: [{ name: 'Order', type: 'link', binding: 'order', linkTo: orders.name }],
    });
  } else if (!lineItems.fields.some((f) => f.binding === 'order' && f.linkTo === orders.id)) {
    ops.push({ op: 'add_field', table: lineItems.name, field: { name: 'Order', type: 'link', binding: 'order', linkTo: orders.name } });
  }
  const want: { binding: 'sku' | 'product' | 'quantity' | 'unit_price'; name: string; type: 'text' | 'number' | 'money' }[] = [
    { binding: 'sku', name: 'Item', type: 'text' },
    { binding: 'product', name: 'Description', type: 'text' },
    { binding: 'quantity', name: 'Qty', type: 'number' },
    { binding: 'unit_price', name: 'Unit price', type: 'money' },
  ];
  for (const w of want) {
    const onOrders = orders.fields.find((f) => f.binding === w.binding);
    const onLines = lineItems?.fields.find((f) => f.binding === w.binding);
    if (onOrders) ops.push({ op: 'move_field', field: onOrders.name, from: orders.name, to: lineItemsName });
    else if (!onLines) ops.push({ op: 'add_field', table: lineItemsName, field: { name: w.name, type: w.type, binding: w.binding } });
  }
  if (!lineItems?.fields.some((f) => f.binding === 'line_total')) {
    ops.push({ op: 'add_field', table: lineItemsName, field: { name: 'Line total', type: 'money', binding: 'line_total' } });
  }
  return ops;
}

export function productOps(d: Design): Operation[] {
  if (d.model.tables.some((t) => t.role === 'products')) return [];
  return [
    {
      op: 'add_table',
      name: 'Products',
      role: 'products',
      fields: [
        { name: 'SKU', type: 'text', binding: 'sku' },
        { name: 'Name', type: 'text', binding: 'product' },
        { name: 'List price', type: 'money', binding: 'list_price' },
      ],
    },
  ];
}
