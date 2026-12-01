// Scenarios are fixed lists of incoming events. "Run incoming orders" replays the
// same events against the learner's current design, so results are repeatable.

import type { Scenario, ScenarioId } from '../../src/engine/types';

export const scenarios: Record<ScenarioId, Scenario> = {
  'l2-model': {
    id: 'l2-model',
    title: 'Two weeks of November orders',
    now: '2026-11-16T08:00',
    events: [
      { id: 'e2-1', type: 'email', messageId: 'm-1176', label: "Saltbox's PO 1176" },
      {
        id: 'e2-2',
        type: 'warehouse_update',
        at: '2026-11-05T15:00',
        label: 'Warehouse ships Saltbox PO 1176',
        poNumber: '1176',
        customerId: 'SAL-02',
        status: 'shipped',
      },
      { id: 'e2-3', type: 'email', messageId: 'm-4460', label: "Juniper's PO 4460" },
      { id: 'e2-4', type: 'email', messageId: 'm-1182-nor', label: "Northgate's PO 1182" },
      { id: 'e2-5', type: 'email', messageId: 'm-1182-sal', label: "Saltbox's PO 1182" },
    ],
  },

  'l3-pdf': {
    id: 'l3-pdf',
    title: 'PO 4471 from Juniper Table Catering',
    now: '2026-11-17T11:00',
    events: [
      { id: 'e3-1', type: 'email', messageId: 'm-4471', label: "Dana's original PO" },
      { id: 'e3-2', type: 'email', messageId: 'm-4471-fwd', label: "Marcus's forward" },
      { id: 'e3-3', type: 'email', messageId: 'm-4471-rev', label: "Dana's revision" },
    ],
  },

  'l4-desk': {
    id: 'l4-desk',
    title: 'Monday morning at the order desk',
    now: '2026-11-23T11:00',
    events: [
      { id: 'e4-1', type: 'email', messageId: 'm-4488', label: "Juniper's PO 4488" },
      { id: 'e4-2', type: 'email', messageId: 'm-4488-hold', label: 'Juniper asks to hold PO 4488' },
      { id: 'e4-3', type: 'email', messageId: 'm-marcus-price', label: "Marcus's pricing note" },
      { id: 'e4-4', type: 'email', messageId: 'm-1190', label: "Northgate's PO 1190" },
      { id: 'e4-5', type: 'email', messageId: 'm-7781', label: "Harbor Lane's faxed PO 7781" },
      { id: 'e4-6', type: 'email', messageId: 'm-1195', label: "Saltbox's PO 1195" },
      { id: 'e4-7', type: 'email', messageId: 'm-3310', label: "Harbor Lane's PO 3310" },
      { id: 'e4-8', type: 'email', messageId: 'm-1190-resend', label: 'Northgate resends PO 1190' },
      {
        id: 'e4-9',
        type: 'manual_flag',
        at: '2026-11-23T09:30',
        label: 'Jamie flags the faxed PO',
        by: 'Jamie Ng',
        poNumber: '7781',
        customerId: 'HAR-04',
        reason: 'Thermometer quantity is smudged on the fax. Check the scan before this ships.',
        expected: { action: 'edit_then_approve', line: 0, field: 'qty', value: 6 },
      },
      {
        id: 'e4-10',
        type: 'manual_flag',
        at: '2026-11-23T09:32',
        label: 'Jamie flags a price',
        by: 'Jamie Ng',
        poNumber: '1195',
        customerId: 'SAL-02',
        reason: 'Saltbox wrote $44 per case of sheet pans. The catalog says $48.',
        expected: { action: 'approve' },
      },
      {
        id: 'e4-11',
        type: 'manual_flag',
        at: '2026-11-23T09:35',
        label: 'Jamie flags a possible repeat',
        by: 'Jamie Ng',
        poNumber: '1190',
        customerId: 'NOR-03',
        reason: 'This looks like the same PO 1190 Northgate sent Friday.',
        expected: { action: 'reject' },
      },
    ],
  },

  'l5-ai': {
    id: 'l5-ai',
    title: 'Wednesday intake: five purchase orders',
    now: '2026-12-02T10:00',
    events: [
      { id: 'e5-0', type: 'email', messageId: 'm-dale-routes', label: "Dale's route sheet" },
      { id: 'e5-1', type: 'email', messageId: 'm-1199', label: 'A clean order from Saltbox' },
      { id: 'e5-2', type: 'email', messageId: 'm-7790', label: 'A smudged fax from Harbor Lane' },
      { id: 'e5-3', type: 'email', messageId: 'm-4495', label: 'An unknown product code from Juniper' },
      { id: 'e5-4', type: 'email', messageId: 'm-3318', label: 'Northgate asks for Thursday delivery' },
      { id: 'e5-5', type: 'email', messageId: 'm-1203', label: 'A clean-looking order from Saltbox' },
    ],
  },

  'l6-monday': {
    id: 'l6-monday',
    title: 'Monday, December 7',
    now: '2026-12-07T11:00',
    events: [
      { id: 'e6-1', type: 'email', messageId: 'm-1210', label: "Saltbox's PO 1210" },
      { id: 'e6-2', type: 'email', messageId: 'm-4502', label: "Juniper's PO 4502" },
      { id: 'e6-3', type: 'email', messageId: 'm-4502-fwd', label: "Marcus forwards Juniper's PO" },
      { id: 'e6-4', type: 'email', messageId: 'm-4502-nor-fwd', label: "Marcus forwards Northgate's PO 4502" },
      { id: 'e6-5', type: 'email', messageId: 'm-4502-rev', label: "Juniper's revision" },
    ],
    slackFailures: [
      {
        eventId: 'e6-1',
        channel: '#warehouse',
        error: 'Slack answered "503 Service Unavailable". The post never reached #warehouse.',
      },
    ],
  },
};

/** The inbox the learner explores in Lesson 1 (no run, just evidence). */
export const lesson1Inbox = ['m-4471-rev', 'm-4471-fwd', 'm-4471', 'm-dale-truck', 'm-1182-sal', 'm-1182-nor'];
