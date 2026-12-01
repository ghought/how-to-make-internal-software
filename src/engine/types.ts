// Core types for the simulated workspace.
//
// A learner's workspace has two halves:
//   - Design: what the learner built (data model, rules, views, permissions, notifications).
//   - Run: what happened when the scenario's incoming events were processed with that design.
// Replaying a scenario throws away the run and keeps the design.

export type Cents = number;

// ---------------------------------------------------------------- case fixtures

export interface Person {
  name: string;
  email: string;
  title?: string;
  /** Used so live AI refers to people the same way the course text does. */
  pronouns?: string;
}

export interface CatalogItem {
  sku: string;
  name: string;
  price: Cents;
}

export interface Customer {
  id: string; // account code, e.g. JUN-01
  name: string;
  domain: string;
  buyer: Person;
  usualQuantity?: number;
}

export interface PoLine {
  sku: string;
  description: string;
  qty: number;
  unitPrice: Cents;
}

export interface PurchaseOrderDoc {
  id: string;
  filename: string;
  customerId: string;
  customerAsWritten: string;
  billTo: string[];
  shipTo?: string[];
  buyer: Person;
  poNumber: string;
  date: string; // ISO date
  revision?: string;
  requestedDelivery?: string;
  terms?: string;
  lines: PoLine[];
  notes?: string;
  /** Visual condition of the document (a faxed scan renders differently). */
  condition?: 'clean' | 'faxed';
  /** Cells that are hard to read on the page, as "line:field" (e.g. "0:qty"). */
  smudged?: string[];
}

export interface NoteDoc {
  id: string;
  filename: string;
  kind: 'note';
  title: string;
  body: string; // markdown
}

export type Doc = (PurchaseOrderDoc & { kind?: 'purchase_order' }) | NoteDoc;

export type Confidence = 'high' | 'medium' | 'low';

/** An authored override for what the AI reads from a document. Keeps tests repeatable. */
export interface ExtractionOverride {
  path: string; // e.g. "lines.0.qty" or "lines.0.sku" or "lines.0.unitPrice"
  value: string | number;
  confidence: Confidence;
  note: string; // why the reading is what it is
  /** For unknown SKUs: the catalog item AI would match it to. */
  suggestion?: string;
  /** What the customer actually meant, when it differs from what is printed. */
  intended?: string | number;
}

export interface Email {
  id: string;
  from: Person;
  to: string[];
  cc?: string[];
  date: string; // ISO datetime
  subject: string;
  body: string;
  attachments: string[]; // doc ids
  forwarded?: { from: Person; to: string[]; cc?: string[]; date: string; subject: string };
  /** The customer asks Fernhill to commit to something (e.g. a delivery date). */
  asksCommitment?: { kind: 'delivery_date'; requested: string; feasible: boolean; note: string };
  extraction?: ExtractionOverride[];
  /** Hold request without a new PO. */
  holdRequest?: { poNumber: string; customerId: string; reason: string };
}

export type ScenarioEvent =
  | { id: string; type: 'email'; messageId: string; label: string }
  | {
      id: string;
      type: 'warehouse_update';
      at: string;
      label: string;
      poNumber: string;
      customerId: string;
      status: 'shipped';
    }
  | {
      id: string;
      type: 'manual_flag';
      at: string;
      label: string;
      by: string;
      poNumber: string;
      customerId: string;
      reason: string;
      expected: ExpectedResolution;
    };

export type ExpectedResolution =
  | { action: 'approve' }
  | { action: 'reject' }
  | { action: 'edit_then_approve'; line: number; field: 'qty' | 'unitPrice'; value: number };

export interface Scenario {
  id: ScenarioId;
  title: string;
  now: string; // the simulated "current time" for ages
  events: ScenarioEvent[];
  /** Simulated Slack outages: the first post caused by this event fails. */
  slackFailures?: { eventId: string; channel: string; error: string }[];
  /** Orders that existed before this scenario began (used for "usual quantity" checks). */
}

export type ScenarioId = 'l2-model' | 'l3-pdf' | 'l4-desk' | 'l5-ai' | 'l6-monday';

// ---------------------------------------------------------------- design

export type TableRole = 'orders' | 'line_items' | 'customers' | 'products';

export type FieldType = 'text' | 'number' | 'money' | 'date' | 'status' | 'link' | 'document';

export const BINDINGS = [
  // orders
  'po_number',
  'customer',
  'order_total',
  'status',
  'received_at',
  'requested_delivery',
  'source_document',
  'messages',
  'review_reason',
  // shared by orders (flat) and line items
  'sku',
  'product',
  'quantity',
  'unit_price',
  // line items
  'order',
  'line_total',
  // customers
  'customer_name',
  'email_domain',
  'account_code',
  // products
  'list_price',
] as const;
export type Binding = (typeof BINDINGS)[number];

export interface Field {
  id: string;
  name: string;
  type: FieldType;
  binding?: Binding;
  linkTo?: string; // table id, when type === 'link'
}

export interface Table {
  id: string;
  name: string;
  role: TableRole;
  fields: Field[];
}

export type IdentityPart = 'po_number' | 'customer' | 'sender';
export type DuplicatePolicy = 'create_new' | 'ignore' | 'review';
export type ChangePolicy = 'create_new' | 'discard' | 'apply' | 'review';
export type ForwardPolicy = 'process' | 'ignore';
export type CheckRule = 'price_matches_catalog' | 'quantity_usual';

export const AI_ACTIONS = ['create_orders', 'use_uncertain_values', 'match_unknown_sku', 'promise_delivery'] as const;
export type AiAction = (typeof AI_ACTIONS)[number];
export type AiMode = 'auto' | 'review';

export type ViewFilter = 'all' | 'active' | 'needs_attention' | 'needs_review' | 'on_hold' | 'shipped';
export type ViewSort = 'oldest_first' | 'newest_first' | 'largest_first';
export type Audience = 'operator' | 'manager' | 'everyone';

export interface View {
  id: string;
  name: string;
  filter: ViewFilter;
  sort: ViewSort;
  audience: Audience;
}

export type NotificationTrigger = 'order_active' | 'needs_attention' | 'daily_digest' | 'delivery_question';
export const NOTIFICATION_CONTEXT = ['customer', 'po_number', 'reason', 'age', 'total', 'lines', 'requested_delivery', 'link'] as const;
export type NotificationContext = (typeof NOTIFICATION_CONTEXT)[number];

export interface NotificationRule {
  id: string;
  trigger: NotificationTrigger;
  channel: string;
  includes: NotificationContext[];
  mention?: string;
}

export type Role = 'operator' | 'manager';
export type Capability = 'approve_reviews' | 'edit_orders' | 'see_review_queue' | 'send_digest';

export interface Design {
  version: number;
  model: { tables: Table[] };
  rules: {
    identity: IdentityPart[];
    duplicates: DuplicatePolicy;
    changes: ChangePolicy;
    forwards: ForwardPolicy;
    checks: CheckRule[];
  };
  ai: Record<AiAction, AiMode>;
  reviewQueue: { sort: ViewSort };
  recordLayout: { sourceDocument: 'beside' | 'link' };
  views: View[];
  notifications: NotificationRule[];
  permissions: Record<Role, Capability[]>;
}

// ---------------------------------------------------------------- run

export type OrderStatus = 'active' | 'needs_review' | 'on_hold' | 'shipped' | 'rejected';

export interface OrderLine {
  sku: string;
  description: string;
  qty: number;
  unitPrice: Cents;
}

export interface OrderVersion {
  at: string;
  messageId?: string;
  lines: OrderLine[];
  note: string;
}

export interface Order {
  id: string;
  key: string;
  poNumber: string;
  customerId: string;
  customerAsWritten: string;
  senderEmail: string;
  status: OrderStatus;
  lines: OrderLine[];
  /** Lines from the PO that the data model had nowhere to store. */
  droppedLines: OrderLine[];
  receivedAt: string;
  requestedDelivery?: string;
  sourceDocId: string;
  messageIds: string[];
  versions: OrderVersion[];
  reviewReason?: string;
  holdReason?: string;
  manual: Record<string, string>; // learner-entered values for unbound fields
}

export type ReviewKind =
  | 'revision'
  | 'possible_duplicate'
  | 'new_order_check'
  | 'uncertain_value'
  | 'unknown_sku'
  | 'price_mismatch'
  | 'unusual_quantity'
  | 'delivery_question'
  | 'manual_flag';

export interface ReviewItem {
  id: string;
  kind: ReviewKind;
  orderId: string;
  messageId?: string;
  eventId: string;
  createdAt: string;
  reason: string;
  proposedLines?: OrderLine[];
  draftReply?: string;
  status: 'open' | 'approved' | 'rejected';
  resolvedAt?: string;
  resolution?: string;
  expected?: ExpectedResolution;
}

export interface SlackPost {
  id: string;
  channel: string;
  at: string;
  ruleId: string;
  orderId?: string;
  eventId?: string;
  kind: 'new_order' | 'order_updated' | 'attention' | 'digest' | 'delivery_question';
  title: string;
  lines: string[];
  includes: NotificationContext[];
  status: 'sent' | 'failed';
  error?: string;
  attempts: number;
}

export interface OutboundEmail {
  id: string;
  to: string;
  at: string;
  subject: string;
  body: string;
  sentBy: 'ai' | 'person';
  commitment?: { kind: 'delivery_date'; date: string; feasible: boolean };
  eventId: string;
}

export type EventOutcome =
  | 'created_order'
  | 'created_order_for_review'
  | 'created_duplicate_order'
  | 'attached_copy'
  | 'queued_copy_for_review'
  | 'revision_created_new_order'
  | 'revision_discarded'
  | 'revision_applied'
  | 'revision_queued'
  | 'ignored_forward'
  | 'marked_shipped'
  | 'flagged'
  | 'put_on_hold'
  | 'not_an_order'
  | 'reprocessed';

export interface AiDecision {
  field: string;
  value: string;
  source: string;
  confidence: Confidence;
  action: 'used' | 'sent_to_review' | 'matched' | 'replied' | 'drafted' | 'flagged_by_check';
  why: string;
  correct: boolean;
}

export interface EventResult {
  eventId: string;
  label: string;
  at: string;
  outcome: EventOutcome;
  orderId?: string;
  text: string; // plain English
  warnings: string[];
  ai: AiDecision[];
}

export interface OperatorAction {
  at: string;
  role: Role;
  text: string;
}

export interface RunState {
  scenarioId: ScenarioId;
  runNumber: number;
  designVersion: number;
  designKey: string;
  startedAt: string;
  orders: Order[];
  reviews: ReviewItem[];
  slack: SlackPost[];
  outbound: OutboundEmail[];
  results: EventResult[];
  actions: OperatorAction[];
  seq: number; // id counter
}

export interface CheckResult {
  id: string;
  label: string;
  pass: boolean;
  detail: string;
}

export interface RunSummary {
  runNumber: number;
  at: string;
  scenarioId: ScenarioId;
  designVersion: number;
  designNote: string;
  activeOrders: number;
  activeTotal: Cents;
  openReviews: number;
  results: { eventId: string; label: string; outcome: EventOutcome; text: string }[];
}
