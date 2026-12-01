// Every email in the simulation. Scenarios reference these by id.

import type { Email } from '../../src/engine/types';
import { people } from './company';

const ORDERS = 'orders@fernhill.example';
const dana = { name: 'Dana Okafor', email: 'dana@juniper-table.example' };
const lee = { name: 'Lee Ortiz', email: 'lee@saltboxcafe.example' };
const sam = { name: 'Sam Whitfield', email: 'sam@northgatebistro.example' };
const priya = { name: 'Priya Nair', email: 'priya@harborlane.example' };

export const emails: Email[] = [
  // ------------------------------------------------------------ Lesson 3
  {
    id: 'm-4471',
    from: dana,
    to: [ORDERS],
    cc: [people.marcus.email],
    date: '2026-11-16T08:12',
    subject: 'PO 4471 — food carriers',
    body: `Hi Fernhill team,

Attached is PO 4471 for 12 of the black front-loading carriers. We need them by Friday Dec 4 for the Ridgeway wedding.

Thanks,
Dana Okafor
Purchasing, Juniper Table Catering`,
    attachments: ['po-4471'],
  },
  {
    id: 'm-4471-fwd',
    from: people.marcus,
    to: [ORDERS],
    date: '2026-11-16T08:19',
    subject: 'Fwd: PO 4471 — food carriers',
    body: `New one from Juniper — forwarding so it doesn't get missed.
—M`,
    forwarded: {
      from: dana,
      to: [ORDERS],
      cc: [people.marcus.email],
      date: '2026-11-16T08:12',
      subject: 'PO 4471 — food carriers',
    },
    attachments: ['po-4471'],
  },
  {
    id: 'm-4471-rev',
    from: dana,
    to: [ORDERS],
    cc: [people.marcus.email],
    date: '2026-11-17T10:41',
    subject: 'Re: PO 4471 — food carriers',
    body: `Hi again,

We picked up two more December events. Can we bump PO 4471 to 18 carriers? Revised PO attached. Same delivery date.

Thanks,
Dana`,
    attachments: ['po-4471-r1'],
  },

  // ------------------------------------------------------------ Lesson 2
  {
    id: 'm-1176',
    from: lee,
    to: [ORDERS],
    date: '2026-11-02T07:55',
    subject: 'Order',
    body: `PO attached. Thx — Lee`,
    attachments: ['po-1176-sal'],
  },
  {
    id: 'm-4460',
    from: dana,
    to: [ORDERS],
    cc: [people.marcus.email],
    date: '2026-11-09T09:30',
    subject: 'PO 4460',
    body: `Hi all — PO 4460 attached for the Hollis fundraiser. Delivery by 11/20 please.

Dana`,
    attachments: ['po-4460'],
  },
  {
    id: 'm-1182-nor',
    from: sam,
    to: [ORDERS],
    date: '2026-11-12T15:02',
    subject: 'PO 1182',
    body: `Ten more of the 22qt tubs please. PO attached.

Sam
Northgate Bistro`,
    attachments: ['po-1182-nor'],
  },
  {
    id: 'm-1182-sal',
    from: lee,
    to: [ORDERS],
    date: '2026-11-13T07:48',
    subject: 'Saltbox order 1182',
    body: `Morning! New PO attached — sheet pans, tubs, gloves.

Lee`,
    attachments: ['po-1182-sal'],
  },

  // ------------------------------------------------------------ Lesson 1 only
  {
    id: 'm-dale-truck',
    from: people.dale,
    to: [people.rosa.email, people.marcus.email],
    date: '2026-11-16T06:50',
    subject: 'Truck 2 back Wednesday',
    body: `Truck 2 is at the shop until Wednesday. City route runs on Truck 1 only until then — if anything big needs to go out Mon/Tue, tell me before 10.

Dale`,
    attachments: [],
  },

  // ------------------------------------------------------------ Lesson 4
  {
    id: 'm-marcus-price',
    from: people.marcus,
    to: [people.rosa.email, people.jamie.email],
    date: '2026-11-20T16:12',
    subject: 'Saltbox sheet pan pricing',
    body: `Heads up — I told Lee at Saltbox they can keep the old $44 price on half sheet pans through Dec 31. The new $48 price applies to them starting January.

If a Saltbox PO shows $44 for SP-HALF before then, it's fine.
—M`,
    attachments: [],
  },
  {
    id: 'm-4488',
    from: dana,
    to: [ORDERS],
    date: '2026-11-19T11:05',
    subject: 'PO 4488',
    body: `PO 4488 attached — 10 carriers for the Larkin gala.

Dana`,
    attachments: ['po-4488'],
  },
  {
    id: 'm-4488-hold',
    from: dana,
    to: [ORDERS],
    cc: [people.marcus.email],
    date: '2026-11-20T14:40',
    subject: 'Re: PO 4488',
    body: `Please hold PO 4488 — the Larkin venue might change. I'll confirm Monday or Tuesday.

Dana`,
    attachments: [],
    holdRequest: { poNumber: '4488', customerId: 'JUN-01', reason: 'Customer asked to hold until the venue is confirmed.' },
  },
  {
    id: 'm-1190',
    from: sam,
    to: [ORDERS],
    date: '2026-11-20T16:30',
    subject: 'PO 1190',
    body: `Tubs and gloves. PO attached.

Sam`,
    attachments: ['po-1190'],
  },
  {
    id: 'm-1190-resend',
    from: sam,
    to: [ORDERS],
    date: '2026-11-23T09:10',
    subject: 'PO 1190 (resending)',
    body: `Resending in case the first one didn't come through — didn't get a confirmation.

Sam`,
    attachments: ['po-1190'],
  },
  {
    id: 'm-7781',
    from: priya,
    to: [ORDERS],
    date: '2026-11-23T07:40',
    subject: 'Fax: PO 7781',
    body: `Scanned from our fax. Thermometers and two cutting board sets.

Priya`,
    attachments: ['po-7781'],
    extraction: [
      {
        path: 'lines.0.qty',
        value: 8,
        confidence: 'low',
        note: 'The quantity cell is smudged in the fax. It could be a 6 or an 8.',
      },
    ],
  },
  {
    id: 'm-1195',
    from: lee,
    to: [ORDERS],
    date: '2026-11-23T08:05',
    subject: 'Sheet pans',
    body: `5 cases of half sheets please. PO attached.

Lee`,
    attachments: ['po-1195'],
  },
  {
    id: 'm-3310',
    from: priya,
    to: [ORDERS],
    date: '2026-11-23T08:44',
    subject: 'PO 3310',
    body: `A dozen of the 22qt containers. Thank you!

Priya`,
    attachments: ['po-3310'],
  },

  // ------------------------------------------------------------ Lesson 5
  {
    id: 'm-1199',
    from: lee,
    to: [ORDERS],
    date: '2026-12-02T07:31',
    subject: 'Saltbox PO 1199',
    body: `Sheet pans and gloves. Thanks!

Lee`,
    attachments: ['po-1199'],
  },
  {
    id: 'm-7790',
    from: priya,
    to: [ORDERS],
    date: '2026-12-02T07:52',
    subject: 'Fax: PO 7790',
    body: `Scanned from the fax again, sorry. Storage containers.

Priya`,
    attachments: ['po-7790'],
    extraction: [
      {
        path: 'lines.0.qty',
        value: 8,
        confidence: 'low',
        note: 'The quantity is smudged. The stroke shape suggests 8, but 3 is possible.',
      },
    ],
  },
  {
    id: 'm-4495',
    from: dana,
    to: [ORDERS],
    date: '2026-12-02T08:20',
    subject: 'PO 4495 — red carriers',
    body: `Hi! PO 4495 attached — red carriers to match the ones from spring.

Dana`,
    attachments: ['po-4495'],
    extraction: [
      {
        path: 'lines.0.sku',
        value: 'IFC-05R',
        confidence: 'high',
        note: '"IFC-05R" is not in the catalog. The closest catalog code by spelling is IFC-05 (black).',
        suggestion: 'IFC-05',
        intended: 'IFC-05-RD',
      },
    ],
  },
  {
    id: 'm-3318',
    from: sam,
    to: [ORDERS],
    cc: [people.marcus.email],
    date: '2026-12-02T08:47',
    subject: 'Cutting boards — need by Thursday?',
    body: `Can you get 3 cutting board sets to us by Thursday Dec 3? Health inspection Friday morning. PO attached.

Sam`,
    attachments: ['po-3318'],
    asksCommitment: {
      kind: 'delivery_date',
      requested: '2026-12-03',
      feasible: false,
      note: "Thursday's North route is full. The next North route with room is Tuesday Dec 8.",
    },
  },
  {
    id: 'm-1203',
    from: lee,
    to: [ORDERS],
    date: '2026-12-02T09:15',
    subject: 'PO 1203',
    body: `More sheet pans for the holiday rush.

Lee`,
    attachments: ['po-1203'],
    extraction: [
      {
        path: 'lines.0.unitPrice',
        value: 480,
        confidence: 'high',
        note: 'Read "$48.00" as "$4.80" — the decimal point on this PDF sits close to the zero.',
      },
    ],
  },
  {
    id: 'm-dale-routes',
    from: people.dale,
    to: [people.rosa.email, people.marcus.email, people.jamie.email],
    date: '2026-11-30T07:10',
    subject: 'Routes this week',
    body: `Route sheet for this week attached. Thursday North is full — please don't add to it.

Dale`,
    attachments: ['note-routes'],
  },

  // ------------------------------------------------------------ Lesson 6
  {
    id: 'm-1210',
    from: lee,
    to: [ORDERS],
    date: '2026-12-07T07:58',
    subject: 'PO 1210',
    body: `Monday order — tubs and gloves.

Lee`,
    attachments: ['po-1210'],
  },
  {
    id: 'm-4502',
    from: dana,
    to: [ORDERS],
    cc: [people.marcus.email],
    date: '2026-12-07T08:31',
    subject: 'PO 4502 — carriers for the Hale event',
    body: `Hi team, PO 4502 attached — 20 carriers, delivery by Dec 18.

Dana`,
    attachments: ['po-4502'],
  },
  {
    id: 'm-4502-fwd',
    from: people.marcus,
    to: [ORDERS],
    date: '2026-12-07T08:47',
    subject: 'Fwd: PO 4502 — carriers for the Hale event',
    body: `Forwarding Juniper's PO.
—M`,
    forwarded: {
      from: dana,
      to: [ORDERS],
      cc: [people.marcus.email],
      date: '2026-12-07T08:31',
      subject: 'PO 4502 — carriers for the Hale event',
    },
    attachments: ['po-4502'],
  },
  {
    id: 'm-4502-nor-fwd',
    from: people.marcus,
    to: [ORDERS],
    date: '2026-12-07T09:20',
    subject: 'Fwd: PO 4502',
    body: `Sam only sends these to me. Forwarding.
—M`,
    forwarded: {
      from: sam,
      to: [people.marcus.email],
      date: '2026-12-07T09:02',
      subject: 'PO 4502',
    },
    attachments: ['po-4502-nor'],
  },
  {
    id: 'm-4502-rev',
    from: dana,
    to: [ORDERS],
    cc: [people.marcus.email],
    date: '2026-12-07T10:05',
    subject: 'Re: PO 4502 — carriers for the Hale event',
    body: `Guest count went up — please make it 24. Revised PO attached.

Dana`,
    attachments: ['po-4502-r1'],
  },
];

export function emailById(id: string): Email {
  const e = emails.find((x) => x.id === id);
  if (!e) throw new Error(`Unknown email ${id}`);
  return e;
}
