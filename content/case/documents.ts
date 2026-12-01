// Purchase orders and internal notes that appear as email attachments.
// Edit freely: the engine reads lines, prices, and PO numbers from here.

import type { Doc, NoteDoc, PurchaseOrderDoc } from '../../src/engine/types';
import { people } from './company';

const juniper = {
  customerId: 'JUN-01',
  customerAsWritten: 'Juniper Table Catering',
  billTo: ['Juniper Table Catering', '418 Alder Works Rd', 'Riverton, ST 40112'],
  buyer: { name: 'Dana Okafor', email: 'dana@juniper-table.example', title: 'Purchasing' },
  terms: 'Net 30',
};
const saltbox = (asWritten: string) => ({
  customerId: 'SAL-02',
  customerAsWritten: asWritten,
  billTo: [asWritten, '22 Wharf St', 'Riverton, ST 40110'],
  buyer: { name: 'Lee Ortiz', email: 'lee@saltboxcafe.example', title: 'Kitchen manager' },
  terms: 'Net 15',
});
const northgate = {
  customerId: 'NOR-03',
  customerAsWritten: 'Northgate Bistro',
  billTo: ['Northgate Bistro', '9 Commons Ave', 'Northgate, ST 40188'],
  buyer: { name: 'Sam Whitfield', email: 'sam@northgatebistro.example', title: 'Chef-owner' },
  terms: 'Net 30',
};
const harbor = {
  customerId: 'HAR-04',
  customerAsWritten: 'Harbor Lane Grill',
  billTo: ['Harbor Lane Grill', '7 Harbor Lane', 'Seacliff, ST 40201'],
  buyer: { name: 'Priya Nair', email: 'priya@harborlane.example', title: 'General manager' },
  terms: 'Net 30',
};

const pos: PurchaseOrderDoc[] = [
  // ---- Lesson 3: the customer can keep sending the PDF
  {
    id: 'po-4471',
    filename: 'Juniper_PO_4471.pdf',
    ...juniper,
    poNumber: '4471',
    date: '2026-11-16',
    requestedDelivery: '2026-12-04',
    lines: [{ sku: 'IFC-05', description: 'Insulated food carrier, front-loading, black', qty: 12, unitPrice: 3500 }],
    notes: 'Deliver to loading dock. Call Dana on arrival.',
  },
  {
    id: 'po-4471-r1',
    filename: 'Juniper_PO_4471_Rev1.pdf',
    ...juniper,
    poNumber: '4471',
    revision: 'Revision 1 — supersedes PO 4471 dated 11/16/2026',
    date: '2026-11-17',
    requestedDelivery: '2026-12-04',
    lines: [{ sku: 'IFC-05', description: 'Insulated food carrier, front-loading, black', qty: 18, unitPrice: 3500 }],
    notes: 'Quantity increased from 12 to 18. All other terms unchanged.',
  },

  // ---- Lesson 2: what the business needs to remember
  {
    id: 'po-1176-sal',
    filename: 'Saltbox_PO1176.pdf',
    ...saltbox('Saltbox Cafe'),
    poNumber: '1176',
    date: '2026-11-02',
    lines: [
      { sku: 'FS-22', description: 'Storage container 22qt w/ lid', qty: 6, unitPrice: 1450 },
      { sku: 'TG-BLK', description: 'Nitrile gloves black 100ct', qty: 4, unitPrice: 1100 },
    ],
  },
  {
    id: 'po-4460',
    filename: 'Juniper_PO_4460.pdf',
    ...juniper,
    poNumber: '4460',
    date: '2026-11-09',
    requestedDelivery: '2026-11-20',
    lines: [
      { sku: 'IFC-05', description: 'Insulated food carrier, front-loading, black', qty: 6, unitPrice: 3500 },
      { sku: 'FS-22', description: 'Food storage container, 22 qt, with lid', qty: 4, unitPrice: 1450 },
    ],
  },
  {
    id: 'po-1182-nor',
    filename: 'Northgate PO 1182.pdf',
    ...northgate,
    poNumber: '1182',
    date: '2026-11-12',
    lines: [{ sku: 'FS-22', description: '22 qt storage w/ lid', qty: 10, unitPrice: 1450 }],
  },
  {
    id: 'po-1182-sal',
    filename: 'Saltbox_PO1182.pdf',
    ...saltbox('Saltbox Café'),
    poNumber: '1182',
    date: '2026-11-13',
    lines: [
      { sku: 'SP-HALF', description: 'Half sheet pan alum. cs/12', qty: 4, unitPrice: 4800 },
      { sku: 'FS-22', description: 'Storage container 22qt w/ lid', qty: 8, unitPrice: 1450 },
      { sku: 'TG-BLK', description: 'Nitrile gloves black 100ct', qty: 6, unitPrice: 1100 },
    ],
  },

  // ---- Lesson 4: the order desk
  {
    id: 'po-7781',
    filename: 'HLG_PO7781_scan.pdf',
    ...harbor,
    poNumber: '7781',
    date: '2026-11-22',
    condition: 'faxed',
    smudged: ['0:qty'],
    lines: [
      { sku: 'TH-PRB', description: 'Probe thermometer', qty: 6, unitPrice: 1900 },
      { sku: 'CB-SET', description: 'Cutting board set, color coded', qty: 2, unitPrice: 6200 },
    ],
  },
  {
    id: 'po-1195',
    filename: 'Saltbox_PO1195.pdf',
    ...saltbox('Saltbox Café'),
    poNumber: '1195',
    date: '2026-11-23',
    lines: [{ sku: 'SP-HALF', description: 'Half sheet pan alum. cs/12', qty: 5, unitPrice: 4400 }],
  },
  {
    id: 'po-1190',
    filename: 'Northgate PO 1190.pdf',
    ...northgate,
    poNumber: '1190',
    date: '2026-11-20',
    lines: [
      { sku: 'FS-22', description: '22 qt storage w/ lid', qty: 6, unitPrice: 1450 },
      { sku: 'TG-BLK', description: 'Gloves, nitrile, black', qty: 10, unitPrice: 1100 },
    ],
  },
  {
    id: 'po-4488',
    filename: 'Juniper_PO_4488.pdf',
    ...juniper,
    poNumber: '4488',
    date: '2026-11-19',
    requestedDelivery: '2026-12-11',
    lines: [{ sku: 'IFC-05', description: 'Insulated food carrier, front-loading, black', qty: 10, unitPrice: 3500 }],
  },
  {
    id: 'po-3310',
    filename: 'HLG_PO3310.pdf',
    ...harbor,
    poNumber: '3310',
    date: '2026-11-23',
    lines: [{ sku: 'FS-22', description: 'Storage container 22 qt', qty: 12, unitPrice: 1450 }],
  },

  // ---- Lesson 5: what AI gets to do
  {
    id: 'po-1199',
    filename: 'Saltbox_PO1199.pdf',
    ...saltbox('Saltbox Café'),
    poNumber: '1199',
    date: '2026-12-02',
    lines: [
      { sku: 'SP-HALF', description: 'Half sheet pan alum. cs/12', qty: 2, unitPrice: 4800 },
      { sku: 'TG-BLK', description: 'Nitrile gloves black 100ct', qty: 5, unitPrice: 1100 },
    ],
  },
  {
    id: 'po-7790',
    filename: 'HLG_PO7790_scan.pdf',
    ...harbor,
    poNumber: '7790',
    date: '2026-12-01',
    condition: 'faxed',
    smudged: ['0:qty'],
    lines: [{ sku: 'FS-22', description: 'Storage container 22 qt', qty: 3, unitPrice: 1450 }],
  },
  {
    id: 'po-4495',
    filename: 'Juniper_PO_4495.pdf',
    ...juniper,
    poNumber: '4495',
    date: '2026-12-02',
    requestedDelivery: '2026-12-15',
    lines: [{ sku: 'IFC-05R', description: 'Food carrier, front-load — red', qty: 12, unitPrice: 3700 }],
    notes: 'Red, to match the carriers we ordered in the spring.',
  },
  {
    id: 'po-3318',
    filename: 'Northgate PO 3318.pdf',
    ...northgate,
    poNumber: '3318',
    date: '2026-12-02',
    requestedDelivery: '2026-12-03',
    lines: [{ sku: 'CB-SET', description: 'Cutting board set', qty: 3, unitPrice: 6200 }],
  },
  {
    id: 'po-1203',
    filename: 'Saltbox_PO1203.pdf',
    ...saltbox('Saltbox Café'),
    poNumber: '1203',
    date: '2026-12-02',
    lines: [{ sku: 'SP-HALF', description: 'Half sheet pan alum. cs/12', qty: 9, unitPrice: 4800 }],
  },

  // ---- Lesson 6: Monday
  {
    id: 'po-1210',
    filename: 'Saltbox_PO1210.pdf',
    ...saltbox('Saltbox Café'),
    poNumber: '1210',
    date: '2026-12-07',
    lines: [
      { sku: 'FS-22', description: 'Storage container 22qt w/ lid', qty: 6, unitPrice: 1450 },
      { sku: 'TG-BLK', description: 'Nitrile gloves black 100ct', qty: 8, unitPrice: 1100 },
    ],
  },
  {
    id: 'po-4502',
    filename: 'Juniper_PO_4502.pdf',
    ...juniper,
    poNumber: '4502',
    date: '2026-12-07',
    requestedDelivery: '2026-12-18',
    lines: [{ sku: 'IFC-05', description: 'Insulated food carrier, front-loading, black', qty: 20, unitPrice: 3500 }],
  },
  {
    id: 'po-4502-r1',
    filename: 'Juniper_PO_4502_Rev1.pdf',
    ...juniper,
    poNumber: '4502',
    revision: 'Revision 1 — supersedes PO 4502 dated 12/07/2026',
    date: '2026-12-07',
    requestedDelivery: '2026-12-18',
    lines: [{ sku: 'IFC-05', description: 'Insulated food carrier, front-loading, black', qty: 24, unitPrice: 3500 }],
    notes: 'Quantity increased from 20 to 24.',
  },
  {
    id: 'po-4502-nor',
    filename: 'Northgate PO 4502.pdf',
    ...northgate,
    poNumber: '4502',
    date: '2026-12-07',
    lines: [{ sku: 'SP-HALF', description: 'Half sheet pans (cs/12)', qty: 3, unitPrice: 4800 }],
  },
];

const notes: NoteDoc[] = [
  {
    id: 'note-routes',
    kind: 'note',
    filename: 'Delivery routes — week of Nov 30.pdf',
    title: 'Delivery routes — week of Nov 30',
    body: `Prepared by ${people.dale.name}, warehouse.

| Day | Route | Stops | Room left |
|---|---|---|---|
| Tue Dec 1 | Coast (Seacliff, Harbor) | 9 | 2 stops |
| Wed Dec 2 | City (Riverton) | 12 | Full |
| **Thu Dec 3** | **North (Northgate, Commons)** | **11** | **Full** |
| Fri Dec 4 | City (Riverton) | 7 | 5 stops |
| Tue Dec 8 | North (Northgate, Commons) | 4 | 8 stops |

Anything for the North route that isn't already on Thursday goes out Tuesday Dec 8. Ask me before promising a date.`,
  },
];

export const documents: Doc[] = [...pos.map((p) => ({ ...p, kind: 'purchase_order' as const })), ...notes];

export function docById(id: string): Doc {
  const d = documents.find((x) => x.id === id);
  if (!d) throw new Error(`Unknown document ${id}`);
  return d;
}

export function poById(id: string): PurchaseOrderDoc {
  const d = docById(id);
  if (d.kind === 'note') throw new Error(`${id} is not a purchase order`);
  return d;
}
