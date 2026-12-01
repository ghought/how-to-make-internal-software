// Rosa's order spreadsheet, as she keeps it today. Lesson 1 evidence.

export interface SheetRow {
  date: string;
  customer: string;
  po: string;
  item: string;
  qty: string;
  price: string;
  notes: string;
  struck?: boolean;
}

export const rosaSheet: { title: string; columns: string[]; rows: SheetRow[] } = {
  title: 'Orders 2026 — Rosa (DO NOT SORT)',
  columns: ['Date', 'Customer', 'PO', 'Item', 'Qty', 'Price', 'Notes'],
  rows: [
    { date: '11/02', customer: 'Saltbox Cafe', po: '1176', item: 'FS-22', qty: '6', price: '14.50', notes: 'shipped 11/5' },
    { date: '11/02', customer: 'Saltbox Cafe', po: '1176', item: 'TG-BLK', qty: '4', price: '11.00', notes: 'shipped 11/5' },
    { date: '11/09', customer: 'Juniper', po: '4460', item: 'IFC-05', qty: '6', price: '35', notes: '' },
    { date: '11/09', customer: 'Juniper', po: '4460', item: 'FS-22', qty: '4', price: '14.50', notes: '' },
    { date: '11/09', customer: 'Juniper', po: '4460', item: 'IFC-05', qty: '6', price: '35', notes: 'dup? Marcus fwd — check', struck: true },
    { date: '11/10', customer: 'Harbor Lane', po: '7702', item: 'TH-PRB', qty: '4', price: '19', notes: 'REV 4→6 per Priya email 11/11' },
    { date: '11/12', customer: 'Northgate', po: '1182', item: 'FS-22', qty: '10', price: '14.50', notes: '' },
    { date: '11/13', customer: 'Saltbox Café', po: '1182', item: 'SP-HALF', qty: '4', price: '48', notes: 'not the Northgate one!' },
    { date: '11/13', customer: 'Saltbox Café', po: '1182', item: 'FS-22', qty: '8', price: '14.50', notes: '' },
    { date: '11/13', customer: 'Saltbox Café', po: '1182', item: 'TG-BLK', qty: '6', price: '11', notes: '' },
    { date: '11/16', customer: 'Juniper', po: '4471', item: 'IFC-05', qty: '12', price: '35', notes: '' },
    { date: '11/16', customer: 'Juniper', po: '4471', item: 'IFC-05', qty: '12', price: '35', notes: 'dup? again Marcus fwd', struck: true },
  ],
};
