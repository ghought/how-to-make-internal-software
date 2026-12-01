// How each lesson's workspace is set up. Lesson prose lives in the .md files next to this one.
//
// Guided suggestions are what learners can pick when live AI isn't available (and alongside it
// when it is). Each one is a request a learner might plausibly make. Some are deliberately
// imperfect: the point is to let learners try them and see what happens.

import { customerOps, identityOps, lineItemOps, productOps, reference } from '../../src/course/reference';
import type { Operation } from '../../src/engine/operations';
import type { Design, ScenarioId } from '../../src/engine/types';

export type TabId =
  | 'inbox'
  | 'sheet'
  | 'orders'
  | 'model'
  | 'ask'
  | 'review'
  | 'views'
  | 'slack'
  | 'rules'
  | 'ai'
  | 'activity'
  | 'handoff';

export interface Suggestion {
  id: string;
  request: string;
  ops: (d: Design) => Operation[];
}

export interface LessonConfig {
  n: number;
  slug: string;
  scenario?: ScenarioId;
  tabs: TabId[];
  firstTab: TabId;
  coworkers: ('rosa' | 'marcus' | 'jamie')[];
  builder: boolean;
  roles?: boolean;
  suggestions: Suggestion[];
}

const s = (id: string, request: string, ops: (d: Design) => Operation[]): Suggestion => ({ id, request, ops });

export const lessonConfigs: LessonConfig[] = [
  {
    n: 1,
    slug: 'watch-the-work',
    tabs: ['inbox', 'sheet', 'orders'],
    firstTab: 'inbox',
    coworkers: ['rosa', 'marcus'],
    builder: false,
    suggestions: [],
  },
  {
    n: 2,
    slug: 'what-to-remember',
    scenario: 'l2-model',
    tabs: ['model', 'orders', 'ask', 'inbox', 'activity'],
    firstTab: 'model',
    coworkers: ['rosa', 'marcus'],
    builder: true,
    suggestions: [
      s('l2-lines', 'Give each order its own list of products, one line per product.', lineItemOps),
      s('l2-customers', 'Keep a list of customers and link each order to one.', customerOps),
      s('l2-identity', 'An order is the combination of the customer and their PO number.', (d) =>
        identityOps(d).length ? identityOps(d) : [{ op: 'set_identity', parts: ['customer', 'po_number'] }],
      ),
      s('l2-products', 'Add a Products table with the catalog and list prices.', productOps),
      s('l2-po-only', 'Recognize orders by PO number only.', () => [{ op: 'set_identity', parts: ['po_number'] }]),
    ],
  },
  {
    n: 3,
    slug: 'keep-the-pdf',
    scenario: 'l3-pdf',
    tabs: ['inbox', 'orders', 'review', 'views', 'slack', 'activity'],
    firstTab: 'inbox',
    coworkers: ['rosa', 'marcus'],
    builder: true,
    suggestions: [
      s('l3-beside', 'Put the original PDF beside the extracted fields so I can review both.', () => [
        { op: 'set_source_document', display: 'beside' },
      ]),
      s('l3-review', 'Ignore forwarded copies, but flag changes in quantity for review.', () => [
        { op: 'set_duplicate_policy', policy: 'ignore' },
        { op: 'set_change_policy', policy: 'review' },
      ]),
      s('l3-apply', 'When a customer sends a revised PO, update the order automatically.', () => [
        { op: 'set_duplicate_policy', policy: 'ignore' },
        { op: 'set_change_policy', policy: 'apply' },
      ]),
      s('l3-queue', 'Show me orders waiting for a human, oldest first.', (d) => [
        { op: 'set_review_queue', sort: 'oldest_first' },
        ...(d.views.some((v) => v.name === 'Waiting for a person')
          ? []
          : [{ op: 'add_view', name: 'Waiting for a person', filter: 'needs_review', sort: 'oldest_first', audience: 'operator' } as Operation]),
      ]),
      s('l3-discard', 'Skip any email with a PO number we already have.', () => [
        { op: 'set_duplicate_policy', policy: 'ignore' },
        { op: 'set_change_policy', policy: 'discard' },
      ]),
      s('l3-noforward', 'Ignore every email that Marcus forwards.', () => [{ op: 'set_forward_policy', policy: 'ignore' }]),
      s('l3-sender', 'Treat each sender’s email as its own order.', () => [{ op: 'set_identity', parts: ['po_number', 'sender'] }]),
    ],
  },
  {
    n: 4,
    slug: 'where-people-are',
    scenario: 'l4-desk',
    tabs: ['review', 'views', 'orders', 'inbox', 'slack', 'rules', 'activity'],
    firstTab: 'review',
    coworkers: ['jamie', 'rosa'],
    builder: true,
    roles: true,
    suggestions: [
      s('l4-stuck-view', 'Make a “What’s stuck” view for Rosa: anything waiting on a person or on hold, oldest first.', (d) =>
        d.views.some((v) => v.name === 'What’s stuck')
          ? [{ op: 'update_view', view: 'What’s stuck', filter: 'needs_attention', sort: 'oldest_first', audience: 'manager' }]
          : [{ op: 'add_view', name: 'What’s stuck', filter: 'needs_attention', sort: 'oldest_first', audience: 'manager' }],
      ),
      s('l4-review-view', 'Make Rosa a view of orders that need review.', (d) =>
        d.views.some((v) => v.name === 'Needs review')
          ? [{ op: 'update_view', view: 'Needs review', filter: 'needs_review', audience: 'manager' }]
          : [{ op: 'add_view', name: 'Needs review', filter: 'needs_review', sort: 'oldest_first', audience: 'manager' }],
      ),
      s('l4-alert', 'Post to #orders when an order needs attention, with the customer, PO, reason, how long it’s waited, and a link.', (d) =>
        d.notifications.some((n) => n.trigger === 'needs_attention')
          ? [{ op: 'update_notification', notification: 'needs_attention', includes: ['customer', 'po_number', 'reason', 'age', 'link'] }]
          : [{ op: 'add_notification', trigger: 'needs_attention', channel: '#orders', includes: ['customer', 'po_number', 'reason', 'age', 'link'] }],
      ),
      s('l4-thin-alert', 'Post “an order needs review” to #orders.', (d) =>
        d.notifications.some((n) => n.trigger === 'needs_attention')
          ? [{ op: 'update_notification', notification: 'needs_attention', includes: ['link'] }]
          : [{ op: 'add_notification', trigger: 'needs_attention', channel: '#orders', includes: ['link'] }],
      ),
      s('l4-digest', 'Send Rosa a digest of what’s stuck in #ops-managers.', (d) =>
        d.notifications.some((n) => n.trigger === 'daily_digest')
          ? []
          : [
              {
                op: 'add_notification',
                trigger: 'daily_digest',
                channel: '#ops-managers',
                includes: ['customer', 'po_number', 'reason', 'age', 'link'],
                mention: '@Rosa',
              },
            ],
      ),
      s('l4-beside', 'Show the PDF beside the order when Jamie checks it.', () => [{ op: 'set_source_document', display: 'beside' }]),
      s('l4-oldest', 'Sort the review queue oldest first.', () => [{ op: 'set_review_queue', sort: 'oldest_first' }]),
    ],
  },
  {
    n: 5,
    slug: 'what-ai-does',
    scenario: 'l5-ai',
    tabs: ['ai', 'review', 'inbox', 'orders', 'rules', 'activity'],
    firstTab: 'ai',
    coworkers: ['rosa', 'marcus'],
    builder: true,
    suggestions: [
      s('l5-clean', 'Let AI create orders from clean POs on its own.', () => [
        { op: 'set_ai_permission', action: 'create_orders', mode: 'auto' },
      ]),
      s('l5-unsure', 'If AI isn’t sure what it read, send it to a person.', () => [
        { op: 'set_ai_permission', action: 'use_uncertain_values', mode: 'review' },
      ]),
      s('l5-sku', 'Don’t let AI guess what an unknown product code means.', () => [
        { op: 'set_ai_permission', action: 'match_unknown_sku', mode: 'review' },
      ]),
      s('l5-delivery', 'Never let AI promise a delivery date. Draft a reply for a person instead.', () => [
        { op: 'set_ai_permission', action: 'promise_delivery', mode: 'review' },
      ]),
      s('l5-price', 'Flag any price that doesn’t match the catalog.', () => [
        { op: 'set_check', check: 'price_matches_catalog', enabled: true },
      ]),
      s('l5-all-review', 'Send every order to a person before it counts.', () => [
        { op: 'set_ai_permission', action: 'create_orders', mode: 'review' },
      ]),
    ],
  },
  {
    n: 6,
    slug: 'survive-monday',
    scenario: 'l6-monday',
    tabs: ['activity', 'orders', 'slack', 'review', 'inbox', 'rules', 'handoff'],
    firstTab: 'activity',
    coworkers: ['jamie'],
    builder: true,
    suggestions: [
      s('l6-copies', 'Treat a copy of a PO we already have as the same order.', () => [{ op: 'set_duplicate_policy', policy: 'ignore' }]),
      s('l6-forwards', 'Process forwarded emails like any other order email.', () => [{ op: 'set_forward_policy', policy: 'process' }]),
      s('l6-identity', 'Recognize orders by customer and PO number.', () => [{ op: 'set_identity', parts: ['customer', 'po_number'] }]),
      s('l6-review', 'Send revised POs to review.', () => [{ op: 'set_change_policy', policy: 'review' }]),
      s('l6-reference', 'Bring my rules up to the reference approach for Monday.', (d) => reference(6, d)),
    ],
  },
];

export function lessonConfig(n: number): LessonConfig {
  const c = lessonConfigs.find((x) => x.n === n);
  if (!c) throw new Error(`No lesson ${n}`);
  return c;
}
