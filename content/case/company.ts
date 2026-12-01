// The fictional business at the center of the course.
// Everything here is invented: the company, people, customers, products, and prices.
// The .example domains are reserved and never route anywhere real.

import type { CatalogItem, Customer, Person } from '../../src/engine/types';

export const company = {
  name: 'Fernhill Supply Co.',
  short: 'Fernhill',
  description:
    'A 14-person wholesaler that sells commercial kitchen supplies to restaurants, cafés, and caterers. Most orders arrive as PDF purchase orders attached to email.',
  ordersInbox: 'orders@fernhill.example',
};

export const people = {
  rosa: { name: 'Rosa Delgado', email: 'rosa@fernhill.example', title: 'Operations manager', pronouns: 'she/her' },
  marcus: { name: 'Marcus Bell', email: 'marcus@fernhill.example', title: 'Sales rep', pronouns: 'he/him' },
  jamie: { name: 'Jamie Ng', email: 'jamie@fernhill.example', title: 'Order desk', pronouns: 'they/them' },
  dale: { name: 'Dale Okonkwo', email: 'dale@fernhill.example', title: 'Warehouse lead', pronouns: 'he/him' },
} satisfies Record<string, Person>;

export const catalog: CatalogItem[] = [
  { sku: 'IFC-05', name: 'Insulated food carrier, front-loading, black', price: 3500 },
  { sku: 'IFC-05-RD', name: 'Insulated food carrier, front-loading, red', price: 3700 },
  { sku: 'SP-HALF', name: 'Half sheet pan, aluminum (case of 12)', price: 4800 },
  { sku: 'FS-22', name: 'Food storage container, 22 qt, with lid', price: 1450 },
  { sku: 'TG-BLK', name: 'Nitrile gloves, black (box of 100)', price: 1100 },
  { sku: 'CB-SET', name: 'Color-coded cutting board set', price: 6200 },
  { sku: 'TH-PRB', name: 'Probe thermometer', price: 1900 },
];

export const customers: Customer[] = [
  {
    id: 'JUN-01',
    name: 'Juniper Table Catering',
    domain: 'juniper-table.example',
    buyer: { name: 'Dana Okafor', email: 'dana@juniper-table.example', title: 'Purchasing' },
    usualQuantity: 15,
  },
  {
    id: 'SAL-02',
    name: 'Saltbox Café',
    domain: 'saltboxcafe.example',
    buyer: { name: 'Lee Ortiz', email: 'lee@saltboxcafe.example', title: 'Kitchen manager' },
    usualQuantity: 8,
  },
  {
    id: 'NOR-03',
    name: 'Northgate Bistro',
    domain: 'northgatebistro.example',
    buyer: { name: 'Sam Whitfield', email: 'sam@northgatebistro.example', title: 'Chef-owner' },
    usualQuantity: 10,
  },
  {
    id: 'HAR-04',
    name: 'Harbor Lane Grill',
    domain: 'harborlane.example',
    buyer: { name: 'Priya Nair', email: 'priya@harborlane.example', title: 'General manager' },
    usualQuantity: 8,
  },
];

export function customerById(id: string): Customer {
  const c = customers.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown customer ${id}`);
  return c;
}

export function catalogItem(sku: string): CatalogItem | undefined {
  return catalog.find((c) => c.sku === sku);
}
