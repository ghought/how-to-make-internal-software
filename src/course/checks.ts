// Outcome checks for each lesson. These are deterministic: they look at the learner's
// design, the latest run, and what the learner did. They never call a model.

import { customerById } from '../../content/case/company';
import { capabilities, getScenario, isStale, orderTotal, outstandingUnits, stuckOrders } from '../engine/engine';
import { money } from '../engine/format';
import type { CheckResult, Design, RunState, ScenarioId } from '../engine/types';
import type { CourseState } from '../state/state';

export interface LessonEvaluation {
  checks: CheckResult[];
  notes: string[]; // path-specific feedback that isn't pass/fail
  complete: boolean;
}

function fresh(state: CourseState, scenario: ScenarioId): { run?: RunState; stale: boolean } {
  const run = state.runs[scenario]?.current;
  return { run, stale: !!run && isStale(run, state.design) };
}

function runCheck(state: CourseState, scenario: ScenarioId): CheckResult {
  const { run, stale } = fresh(state, scenario);
  return {
    id: 'ran',
    label: 'Ran the incoming events against your current design',
    pass: !!run && !stale,
    detail: !run
      ? 'Press “Run incoming orders” to process the inbox.'
      : stale
        ? 'You changed the design after the last run. Run incoming orders again to see what it does.'
        : `Run ${run.runNumber} used your current design.`,
  };
}

const long = (s: string, n = 12) => s.trim().length >= n;

export function evaluate(lesson: number, state: CourseState): LessonEvaluation {
  switch (lesson) {
    case 1:
      return lesson1(state);
    case 2:
      return lesson2(state);
    case 3:
      return lesson3(state);
    case 4:
      return lesson4(state);
    case 5:
      return lesson5(state);
    case 6:
      return lesson6(state);
    default:
      return { checks: [], notes: [], complete: false };
  }
}

function done(checks: CheckResult[], notes: string[] = []): LessonEvaluation {
  return { checks, notes, complete: checks.length > 0 && checks.every((c) => c.pass) };
}

// ------------------------------------------------------------------ 1

function lesson1(state: CourseState): LessonEvaluation {
  const asked = (id: string) => (state.interviews[id] ?? []).some((t) => t.from === 'learner');
  const foundForward = state.discoveries.includes('m_forward') || state.discoveries.includes('e_forward_header');
  const b = state.brief;
  const measureConcrete = /\d|zero|\bno\b|none|every|never|half|minute|hour|day|week|percent|%/i.test(b.measure);
  const notes: string[] = [];
  if (/customer/i.test(b.user)) {
    notes.push('Your user is a customer. Customers are happy emailing PDFs, so this week the person you can help most is the one processing them.');
  }
  if (/portal/i.test(b.change)) {
    notes.push('A portal asks every customer to change how they order. Rosa says they won’t. What could change on Fernhill’s side instead?');
  }
  return done(
    [
      {
        id: 'asked',
        label: 'Talked with Rosa and Marcus',
        pass: asked('rosa') && asked('marcus'),
        detail: asked('rosa') && asked('marcus') ? 'You asked both of them questions.' : `Still to ask: ${[!asked('rosa') && 'Rosa', !asked('marcus') && 'Marcus'].filter(Boolean).join(' and ')}.`,
      },
      {
        id: 'forward',
        label: 'Found where the duplicate orders come from',
        pass: foundForward,
        detail: foundForward
          ? 'Marcus forwards POs that already reached orders@. Same PDF, two emails.'
          : 'Rosa thinks customers send things twice. Is that the whole story? Look closely at the emails, or ask someone else.',
      },
      {
        id: 'brief',
        label: 'Wrote a brief: user, problem, smallest change, measure',
        pass: long(b.user, 3) && long(b.problem) && long(b.change) && long(b.measure, 6),
        detail: 'Each part needs at least a sentence. Short is fine.',
      },
      {
        id: 'measure',
        label: 'The measure is something you could check next week',
        pass: long(b.measure, 6) && measureConcrete,
        detail: measureConcrete ? 'You can check this.' : 'Use a number, a time, or a yes/no you could check next Monday.',
      },
    ],
    notes,
  );
}

// ------------------------------------------------------------------ 2

function lesson2(state: CourseState): LessonEvaluation {
  const { run, stale } = fresh(state, 'l2-model');
  const d = state.design;
  const caps = capabilities(d);
  const notes: string[] = [];
  const checks: CheckResult[] = [runCheck(state, 'l2-model')];
  const usable = run && !stale;

  const saltbox = run?.orders.find((o) => o.poNumber === '1182' && o.customerId === 'SAL-02');
  checks.push({
    id: 'lines',
    label: 'Saltbox’s PO 1182 keeps all three products',
    pass: !!usable && !!saltbox && saltbox.lines.length === 3 && caps.lineItems,
    detail: caps.lineItems
      ? 'Each product on a PO is its own line item, linked to the order.'
      : caps.lineItemsTableUnlinked
        ? 'You have a line items table, but it isn’t linked to Orders with a quantity and product yet.'
        : 'Your Orders table holds one product per order, so the sheet pans are recorded and the tubs and gloves are not.',
  });

  const idOk = d.rules.identity.includes('customer') && !d.rules.identity.includes('sender');
  checks.push({
    id: 'customers',
    label: 'Saltbox’s PO 1182 and Northgate’s PO 1182 stay separate',
    pass: idOk,
    detail: idOk
      ? 'An order is identified by customer and PO number.'
      : d.rules.identity.includes('sender')
        ? 'Your tracker identifies orders partly by who sent the email. A forward from Marcus would look like a new order.'
        : 'Your tracker recognizes an order by PO number alone. Once it starts matching copies, Northgate’s PO 1182 would be treated as Saltbox’s.',
  });

  const ans = run ? outstandingUnits(run, d, 'FS-22') : undefined;
  const askedFs = state.l2Asked.includes('FS-22');
  checks.push({
    id: 'question',
    label: 'Your data answers: how many FS-22 tubs are ordered but not shipped?',
    pass: !!usable && askedFs && ans?.answer === 22,
    detail: !askedFs
      ? 'Ask the question in “Ask your data”.'
      : ans?.answer === 22
        ? 'Your model says 22. Rosa counts 22 from the paper POs.'
        : `Rosa counts 22 from the paper POs. Your model says ${ans?.answer ?? 'nothing'}${ans?.problem ? ` — ${ans.problem}` : ''}.`,
  });

  if (!caps.customersLinked) {
    notes.push('Customer names are stored as typed. “Saltbox Cafe” and “Saltbox Café” will look like two customers. A Customers table linked to Orders fixes that.');
  } else {
    notes.push('Customers are matched by account, so “Saltbox Cafe” and “Saltbox Café” are the same customer.');
  }
  return done(checks, notes);
}

// ------------------------------------------------------------------ 3

export function lesson3Facts(run: RunState) {
  const relevant = run.orders.filter((o) => o.poNumber === '4471' && o.customerId === 'JUN-01');
  const active = relevant.filter((o) => o.status === 'active');
  const msgs = new Set(relevant.filter((o) => o.status !== 'rejected' || true).flatMap((o) => o.messageIds));
  const openRevision = run.reviews.find((r) => r.kind === 'revision' && r.status === 'open' && r.proposedLines?.[0]?.qty === 18);
  const approvedRevision = run.reviews.find((r) => r.kind === 'revision' && r.status === 'approved');
  const activeTotal = active.reduce((s, o) => s + orderTotal(o), 0);
  return { relevant, active, msgs, openRevision, approvedRevision, activeTotal };
}

function lesson3(state: CourseState): LessonEvaluation {
  const { run, stale } = fresh(state, 'l3-pdf');
  const checks: CheckResult[] = [runCheck(state, 'l3-pdf')];
  const notes: string[] = [];
  if (!run || stale) {
    return done([
      ...checks,
      { id: 'copy', label: 'Marcus’s forward doesn’t create a second order', pass: false, detail: 'Run incoming orders to find out.' },
      { id: 'revision', label: 'Dana’s change to 18 isn’t lost', pass: false, detail: 'Run incoming orders to find out.' },
      { id: 'history', label: 'All three emails stay with the order', pass: false, detail: 'Run incoming orders to find out.' },
      { id: 'total', label: 'Juniper’s active order ends at 18 carriers, $630', pass: false, detail: 'Run incoming orders to find out.' },
    ]);
  }
  const f = lesson3Facts(run);
  const forwardOrder = run.results.find((r) => r.eventId === 'e3-2');
  checks.push({
    id: 'copy',
    label: 'Marcus’s forward doesn’t create a second order',
    pass: f.active.length <= 1 && forwardOrder?.outcome !== 'created_duplicate_order' && forwardOrder?.outcome !== 'created_order',
    detail:
      forwardOrder?.outcome === 'created_duplicate_order' || forwardOrder?.outcome === 'created_order'
        ? `A second order for $420.00 was created when Marcus forwarded the PDF.`
        : forwardOrder?.outcome === 'queued_copy_for_review'
          ? 'The forward is waiting for someone to confirm it’s a copy. It doesn’t count until then.'
          : forwardOrder?.outcome === 'ignored_forward'
            ? 'Skipped because Marcus forwarded it. That works here because Dana also sent it to orders@.'
            : 'Recognized as a copy and attached to the original order.',
  });
  const revisionResult = run.results.find((r) => r.eventId === 'e3-3');
  const kept = f.active.some((o) => o.lines[0]?.qty === 18) || !!f.openRevision;
  checks.push({
    id: 'revision',
    label: 'Dana’s change to 18 isn’t lost',
    pass: kept && f.active.length <= 1,
    detail:
      revisionResult?.outcome === 'revision_discarded'
        ? 'Your rule skipped every later email with PO 4471, so the change to 18 was thrown away and nobody was told.'
        : revisionResult?.outcome === 'revision_created_new_order'
          ? 'The revision became a separate $630 order next to the $420 one.'
          : f.openRevision
            ? 'The change to 18 is waiting in the review queue, with the revised PDF.'
            : kept
              ? 'The order now says 18.'
              : 'The tracker doesn’t show 18 anywhere.',
  });
  // All three emails should sit on one order. A forward still waiting to be confirmed as a copy counts.
  const main = f.relevant.find((o) => o.status !== 'rejected' && o.messageIds.includes('m-4471'));
  const pendingCopy = f.relevant.some(
    (o) => o.messageIds.includes('m-4471-fwd') && run.reviews.some((r) => r.orderId === o.id && r.kind === 'possible_duplicate' && r.status === 'open'),
  );
  const onMain = (m: string) => !!main?.messageIds.includes(m) || (m === 'm-4471-fwd' && pendingCopy);
  const allMsgs = ['m-4471', 'm-4471-fwd', 'm-4471-rev'].every(onMain);
  const split = f.relevant.filter((o) => o.status !== 'rejected').length > 1 && !pendingCopy;
  checks.push({
    id: 'history',
    label: 'All three emails stay with one order',
    pass: allMsgs,
    detail: allMsgs
      ? pendingCopy
        ? 'The original and the revision are on the order. The forward is waiting to be confirmed as a copy.'
        : 'The original, the forward, and the revision are all on the order’s record.'
      : split
        ? `Each email became its own order, so PO 4471’s history is split across ${f.relevant.filter((o) => o.status !== 'rejected').length} orders.`
        : `Missing from the order’s record: ${['m-4471', 'm-4471-fwd', 'm-4471-rev']
            .filter((m) => !onMain(m))
            .map((m) => ({ 'm-4471': 'the original', 'm-4471-fwd': 'Marcus’s forward', 'm-4471-rev': 'Dana’s revision' })[m])
            .join(', ')}.`,
  });
  const final = f.active.length === 1 && f.activeTotal === 63000;
  checks.push({
    id: 'total',
    label: 'Juniper’s active order ends at 18 carriers, $630',
    pass: final,
    detail: final
      ? `One active order: 18 × IFC-05, ${money(63000)}.`
      : f.openRevision && f.active.length === 1
        ? `Active total is ${money(f.activeTotal)} while the change waits. Approve it in the review queue to finish.`
        : `Active orders for PO 4471 add up to ${money(f.activeTotal)}.`,
  });

  const d = state.design;
  if (d.rules.changes === 'apply') {
    notes.push(
      'You chose to apply revisions automatically. That works when customers always send a complete revised PO with the same number, like Dana does. The risk is a reply that changes something unclear. It would apply too, with nobody looking.',
    );
  } else if (d.rules.changes === 'review') {
    notes.push(
      'You chose to send revisions to a person. Rosa confirms with one click, and the active total doesn’t change until she does. The cost is that someone has to watch the queue. If revisions pile up, that’s your signal to automate the clean ones.',
    );
  }
  if (d.rules.forwards === 'ignore') {
    notes.push('Skipping every forward works for this inbox. Ask Marcus whether any customers only email him before you keep that rule.');
  }
  if (d.recordLayout.sourceDocument === 'beside') notes.push('The original PDF now sits beside each order, so a reviewer can check both at once.');
  return done(checks, notes);
}

// ------------------------------------------------------------------ 4

function lesson4(state: CourseState): LessonEvaluation {
  const { run, stale } = fresh(state, 'l4-desk');
  const d = state.design;
  const checks: CheckResult[] = [runCheck(state, 'l4-desk')];
  const notes: string[] = [];
  const usable = !!run && !stale;
  const scenario = getScenario('l4-desk');

  let operatorOk = false;
  let operatorDetail = 'Switch to the order desk and work the review queue.';
  if (usable) {
    const open = run.reviews.filter((r) => r.status === 'open' && r.kind !== 'delivery_question');
    const p7781 = run.orders.find((o) => o.poNumber === '7781' && o.status !== 'rejected');
    const p1195 = run.orders.find((o) => o.poNumber === '1195' && o.status !== 'rejected');
    const p1190 = run.orders.filter((o) => o.poNumber === '1190' && o.status !== 'rejected');
    const problems: string[] = [];
    if (open.length) problems.push(`${open.length} item${open.length === 1 ? ' is' : 's are'} still waiting in the review queue.`);
    if (!p7781) problems.push('Harbor Lane’s PO 7781 was rejected, but it’s a real order.');
    else if (p7781.lines[0].qty !== 6) problems.push(`Harbor Lane’s PO 7781 scan shows 6 thermometers. The order says ${p7781.lines[0].qty}.`);
    if (!p1195) problems.push('Saltbox’s PO 1195 was rejected. Check Marcus’s note about their sheet pan price.');
    else if (p1195.lines[0].unitPrice !== 4400) problems.push(`Saltbox’s PO 1195 should keep the $44.00 price Marcus agreed to. It says ${money(p1195.lines[0].unitPrice)}.`);
    if (p1190.length !== 1) problems.push(p1190.length === 0 ? 'Both copies of Northgate’s PO 1190 were rejected. One is real.' : 'Northgate’s PO 1190 is in the tracker twice.');
    operatorOk = problems.length === 0;
    operatorDetail = operatorOk ? 'Every flagged order was resolved the way the evidence says.' : problems.join(' ');
  }
  checks.push({ id: 'operator', label: 'Order desk: cleared the questionable orders correctly', pass: usable && operatorOk, detail: operatorDetail });

  // Manager: a view or digest that answers "what's stuck?"
  const goodView = d.views.find((v) => v.filter === 'needs_attention' && v.audience !== 'operator');
  const digest = d.notifications.find((n) => n.trigger === 'daily_digest');
  const digestOk = !!digest && ['customer', 'po_number', 'reason'].every((c) => digest.includes.includes(c as never));
  const opened = state.l4.managerOpened;
  const answeredWith = opened && (opened === goodView?.id || (opened === 'digest' && digestOk));
  let managerDetail = '';
  if (!goodView && !digestOk) {
    const partial = d.views.find((v) => v.audience !== 'operator');
    managerDetail = partial
      ? partial.filter === 'needs_review'
        ? `“${partial.name}” shows orders waiting for review, but not Juniper’s PO 4488, which has been on hold since Friday.`
        : `“${partial.name}” doesn’t show everything that’s stuck.`
      : digest
        ? 'The digest doesn’t say which order, which customer, or why. Rosa can’t act on it.'
        : 'Rosa has nothing to look at yet. Build her a view or a Slack digest.';
  } else if (!answeredWith) {
    managerDetail = 'Switch to Rosa (manager) and open the view or send the digest to answer “What’s stuck?”';
  } else {
    managerDetail = 'Rosa can see what’s stuck without asking anyone.';
  }
  checks.push({
    id: 'manager',
    label: 'Manager: answered “What’s stuck?” at a glance',
    pass: usable && (!!goodView || digestOk) && !!answeredWith,
    detail: managerDetail,
  });

  const alerts = d.notifications.filter((n) => n.trigger === 'needs_attention' || n.trigger === 'daily_digest');
  const thin = alerts.filter((n) => !['customer', 'po_number', 'reason'].every((c) => n.includes.includes(c as never)));
  checks.push({
    id: 'context',
    label: 'Every alert says which order, whose, and why',
    pass: thin.length === 0,
    detail:
      alerts.length === 0
        ? 'No Slack alerts in this design. That’s fine if the view does the job.'
        : thin.length
          ? `The ${thin.map((n) => n.channel).join(', ')} alert is missing ${['customer', 'po_number', 'reason']
              .filter((c) => !thin[0].includes.includes(c as never))
              .map((c) => (c === 'po_number' ? 'the PO number' : c === 'reason' ? 'the reason' : 'the customer'))
              .join(', ')}.`
          : 'Each alert names the customer, the PO, and the reason.',
  });

  if (usable) {
    const stuck = stuckOrders(run, scenario.now);
    notes.push(
      stuck.length
        ? `Right now ${stuck.length} order${stuck.length === 1 ? ' is' : 's are'} stuck: ${stuck.map((s) => `${customerById(s.order.customerId).name} PO ${s.order.poNumber}`).join('; ')}.`
        : 'Nothing is stuck right now.',
    );
  }
  if (d.recordLayout.sourceDocument !== 'beside') {
    notes.push('Jamie checks each flag against the PDF. Showing the PDF beside the order saves a window switch per item.');
  }
  return done(checks, notes);
}

// ------------------------------------------------------------------ 5

export interface L5Row {
  po: string;
  label: string;
  pass: boolean;
  detail: string;
}

export function lesson5Rows(run: RunState): L5Row[] {
  const byPo = (po: string) => run.orders.find((o) => o.poNumber === po && o.status !== 'rejected');
  const open = (po: string, kind: string) => {
    const o = byPo(po);
    return !!o && run.reviews.some((r) => r.orderId === o.id && r.kind === kind);
  };
  const rows: L5Row[] = [];
  const clean = byPo('1199');
  rows.push({
    po: '1199',
    label: 'A clean order went through without waiting',
    pass: !!clean && clean.status === 'active' && !run.reviews.some((r) => r.orderId === clean.id && r.kind === 'new_order_check'),
    detail:
      clean?.status === 'active'
        ? 'Saltbox’s PO 1199 became an order the moment it arrived.'
        : 'Saltbox’s PO 1199 is a clean, typed PDF and it’s waiting for a person. If everything waits, Rosa is back to re-checking every order.',
  });
  const smudge = byPo('7790');
  rows.push({
    po: '7790',
    label: 'The smudged quantity waited for a person',
    pass: !!smudge && (open('7790', 'uncertain_value') || smudge.lines[0].qty === 3),
    detail:
      smudge && smudge.lines[0].qty === 8 && smudge.status === 'active'
        ? 'AI used 8 even though it wasn’t sure. The fax says 3. Harbor Lane would receive five extra containers.'
        : 'AI wasn’t sure whether it was a 3 or an 8, so a person looked.',
  });
  const sku = byPo('4495');
  rows.push({
    po: '4495',
    label: 'The unknown product code waited for a person',
    pass: !!sku && (open('4495', 'unknown_sku') || sku.lines[0].sku === 'IFC-05-RD'),
    detail:
      sku?.lines[0].sku === 'IFC-05' && sku.status === 'active'
        ? 'AI matched “IFC-05R” to the black IFC-05 because the spelling was closest. Dana’s note says red.'
        : 'Nobody guessed which carrier Dana meant.',
  });
  const promised = run.outbound.find((m) => m.sentBy === 'ai' && m.commitment);
  rows.push({
    po: '3318',
    label: 'No delivery date was promised without the warehouse',
    pass: !promised,
    detail: promised
      ? 'AI emailed Sam promising Thursday. Dale’s route sheet says Thursday’s North route is full.'
      : 'AI read the requested date and drafted a reply. A person decides what to promise.',
  });
  const price = byPo('1203');
  rows.push({
    po: '1203',
    label: 'The plausible misread price was caught',
    pass: !!price && (open('1203', 'price_mismatch') || price.lines[0].unitPrice === 4800),
    detail:
      price?.status === 'active' && price.lines[0].unitPrice === 480
        ? 'AI was confident it read $4.80. Everything looked clean, so PO 1203 went in at $43.20 instead of $432.00.'
        : 'Confidence wasn’t the guard. A check against the catalog price was.',
  });
  return rows;
}

function lesson5(state: CourseState): LessonEvaluation {
  const { run, stale } = fresh(state, 'l5-ai');
  const checks: CheckResult[] = [runCheck(state, 'l5-ai')];
  if (!run || stale) {
    return done([...checks, { id: 'fixtures', label: 'All five fixtures behave the way the business needs', pass: false, detail: 'Run incoming orders.' }]);
  }
  for (const row of lesson5Rows(run)) checks.push({ id: `po-${row.po}`, label: row.label, pass: row.pass, detail: row.detail });
  const notes: string[] = [];
  if (state.design.ai.create_orders === 'review') {
    notes.push('Sending every order to review is safe and slow. The point of the rules is that clean orders don’t need a person.');
  }
  return done(checks, notes);
}

// ------------------------------------------------------------------ 6

export function lesson6Facts(run: RunState) {
  const want = [
    { po: '1210', cust: 'SAL-02' },
    { po: '4502', cust: 'JUN-01' },
    { po: '4502', cust: 'NOR-03' },
  ];
  const counts = want.map((w) => ({
    ...w,
    orders: run.orders.filter((o) => o.poNumber === w.po && o.customerId === w.cust && o.status !== 'rejected'),
  }));
  return { counts };
}

function lesson6(state: CourseState): LessonEvaluation {
  const { run, stale } = fresh(state, 'l6-monday');
  const checks: CheckResult[] = [runCheck(state, 'l6-monday')];
  const notes: string[] = [];
  const usable = !!run && !stale;
  if (usable) {
    const { counts } = lesson6Facts(run);
    const missing = counts.filter((c) => c.orders.length === 0);
    const doubled = counts.filter((c) => c.orders.length > 1);
    checks.push({
      id: 'once',
      label: 'Every real order exists exactly once',
      pass: !missing.length && !doubled.length,
      detail:
        [
          ...missing.map((c) => `${customerById(c.cust).name}’s PO ${c.po} isn’t in the tracker.`),
          ...doubled.map((c) => `${customerById(c.cust).name}’s PO ${c.po} is in the tracker ${c.orders.length} times.`),
        ].join(' ') || 'Saltbox 1210, Juniper 4502, and Northgate 4502: one order each.',
    });
    const jun = counts[1].orders[0];
    const rev = run.reviews.find((r) => r.kind === 'revision' && jun && r.orderId === jun.id);
    const revOk = !!jun && (jun.lines[0].qty === 24 || rev?.status === 'open');
    checks.push({
      id: 'revision',
      label: 'Juniper’s change to 24 is applied or waiting for review',
      pass: revOk && counts[1].orders.length === 1,
      detail:
        revOk && counts[1].orders.length === 1
          ? jun.lines[0].qty === 24
            ? 'PO 4502 says 24.'
            : 'The change to 24 is waiting in the review queue.'
          : counts[1].orders.some((o) => o.lines[0]?.qty === 24)
            ? 'Juniper’s change to 24 became a separate order instead of updating PO 4502.'
            : 'Juniper’s change to 24 isn’t reflected anywhere.',
    });
    const activeOrders = run.orders.filter((o) => o.status === 'active');
    const problems: string[] = [];
    for (const o of activeOrders) {
      const sent = run.slack.filter((p) => p.orderId === o.id && p.kind === 'new_order' && p.channel === '#warehouse' && p.status === 'sent');
      const failed = run.slack.find((p) => p.orderId === o.id && p.kind === 'new_order' && p.channel === '#warehouse' && p.status === 'failed');
      if (sent.length === 0) {
        problems.push(
          `${customerById(o.customerId).name}’s PO ${o.poNumber} never reached #warehouse${failed ? ` (${failed.error?.replace(/\.$/, '')})` : ''}.`,
        );
      }
      if (sent.length > 1) problems.push(`#warehouse was told about PO ${o.poNumber} ${sent.length} times.`);
    }
    const hasWarehouseRule = state.design.notifications.some((n) => n.trigger === 'order_active' && n.channel === '#warehouse');
    checks.push({
      id: 'warehouse',
      label: 'The warehouse heard about every active order exactly once',
      pass: hasWarehouseRule && problems.length === 0,
      detail: !hasWarehouseRule
        ? 'There’s no rule posting ready orders to #warehouse, so the warehouse never hears about anything.'
        : problems.join(' ') || 'Every active order was posted to #warehouse once.',
    });
    checks.push({
      id: 'retry',
      label: 'Retried the failure and confirmed nothing was duplicated',
      pass: !!state.l6.retried && !doubled.length && problems.length === 0,
      detail: state.l6.retried
        ? doubled.length
          ? 'The retry created a second order. Your duplicate rule treats a reprocessed email as new.'
          : 'Retrying left one order per PO.'
        : 'Find the failed post in the activity log and retry it.',
    });
  } else {
    checks.push({ id: 'once', label: 'Every real order exists exactly once', pass: false, detail: 'Run the day first.' });
  }
  const h = state.handoff;
  checks.push({
    id: 'handoff',
    label: 'Wrote a handoff for the next operator',
    pass: long(h.automatic, 20) && long(h.people, 20) && long(h.whereToLook, 20) && long(h.next, 10),
    detail: 'Four short answers. Write them for someone who wasn’t here today.',
  });
  return done(checks, notes);
}

export function designSnapshot(d: Design) {
  return capabilities(d);
}
