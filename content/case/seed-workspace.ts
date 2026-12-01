// The tracker Marcus built in a weekend. Every learner workspace starts here.
// It works, but it creates one order for every email that has a PDF attached.

import type { Design } from '../../src/engine/types';

export function seedDesign(): Design {
  return {
    version: 1,
    model: {
      tables: [
        {
          id: 't-orders',
          name: 'Orders',
          role: 'orders',
          fields: [
            { id: 'f-po', name: 'PO number', type: 'text', binding: 'po_number' },
            { id: 'f-customer', name: 'Customer', type: 'text', binding: 'customer' },
            { id: 'f-sku', name: 'Item', type: 'text', binding: 'sku' },
            { id: 'f-product', name: 'Description', type: 'text', binding: 'product' },
            { id: 'f-qty', name: 'Qty', type: 'number', binding: 'quantity' },
            { id: 'f-price', name: 'Unit price', type: 'money', binding: 'unit_price' },
            { id: 'f-total', name: 'Total', type: 'money', binding: 'order_total' },
            { id: 'f-status', name: 'Status', type: 'status', binding: 'status' },
            { id: 'f-received', name: 'Received', type: 'date', binding: 'received_at' },
            { id: 'f-source', name: 'Source email', type: 'document', binding: 'source_document' },
          ],
        },
      ],
    },
    rules: {
      identity: ['po_number'],
      duplicates: 'create_new',
      changes: 'create_new',
      forwards: 'process',
      checks: [],
    },
    ai: {
      create_orders: 'auto',
      use_uncertain_values: 'auto',
      match_unknown_sku: 'auto',
      promise_delivery: 'auto',
    },
    reviewQueue: { sort: 'newest_first' },
    recordLayout: { sourceDocument: 'link' },
    views: [],
    notifications: [
      {
        id: 'n-warehouse',
        trigger: 'order_active',
        channel: '#warehouse',
        includes: ['customer', 'po_number', 'lines', 'requested_delivery'],
      },
    ],
    permissions: {
      operator: ['approve_reviews', 'edit_orders', 'see_review_queue'],
      manager: ['see_review_queue', 'send_digest'],
    },
  };
}
