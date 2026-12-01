import { describe, expect, it } from 'vitest';
import { seedDesign } from '../content/case/seed-workspace';
import {
  activeOrders,
  activeTotal,
  approveReview,
  compareRuns,
  editLine,
  outstandingUnits,
  rejectReview,
  reprocessEvent,
  retryPost,
  reviewQueue,
  runScenario,
  stuckOrders,
  summarize,
  viewOrders,
} from '../src/engine/engine';
import { applyOperations } from '../src/engine/operations';
import type { Design } from '../src/engine/types';
import { reference } from '../src/course/reference';

function withOps(d: Design, ops: unknown[]) {
  return applyOperations(d, ops).design;
}

describe('Lesson 3: the customer can keep sending the PDF', () => {
  it('the flawed tracker creates three active orders totaling $1,470', () => {
    const run = runScenario(seedDesign(), 'l3-pdf');
    expect(activeOrders(run)).toHaveLength(3);
    expect(activeTotal(run)).toBe(147000);
    expect(run.results[1].outcome).toBe('created_duplicate_order');
    expect(run.results[1].text).toContain('Marcus forwarded');
    expect(run.results[1].text).toContain('$420.00');
  });

  it('auto-applying revisions gives one active order for 18 units at $630, keeping all three emails', () => {
    const d = withOps(seedDesign(), [
      { op: 'set_duplicate_policy', policy: 'ignore' },
      { op: 'set_change_policy', policy: 'apply' },
    ]);
    const run = runScenario(d, 'l3-pdf');
    const active = activeOrders(run);
    expect(active).toHaveLength(1);
    expect(active[0].lines[0].qty).toBe(18);
    expect(activeTotal(run)).toBe(63000);
    expect(active[0].messageIds).toEqual(['m-4471', 'm-4471-fwd', 'm-4471-rev']);
    expect(active[0].versions.map((v) => v.lines[0].qty)).toEqual([12, 18]);
  });

  it('routing revisions to review keeps $420 active with the proposed change visible', () => {
    const d = withOps(seedDesign(), [
      { op: 'set_duplicate_policy', policy: 'ignore' },
      { op: 'set_change_policy', policy: 'review' },
    ]);
    const run = runScenario(d, 'l3-pdf');
    expect(activeOrders(run)).toHaveLength(1);
    expect(activeTotal(run)).toBe(42000);
    const queue = reviewQueue(run, d);
    expect(queue).toHaveLength(1);
    expect(queue[0].kind).toBe('revision');
    expect(queue[0].proposedLines?.[0].qty).toBe(18);
  });

  it('approving the pending revision updates the active order exactly once', () => {
    const d = withOps(seedDesign(), [
      { op: 'set_duplicate_policy', policy: 'ignore' },
      { op: 'set_change_policy', policy: 'review' },
    ]);
    const run = runScenario(d, 'l3-pdf');
    const item = reviewQueue(run, d)[0];
    const once = approveReview(run, d, item.id);
    expect(activeTotal(once)).toBe(63000);
    expect(activeOrders(once)).toHaveLength(1);
    const twice = approveReview(once, d, item.id);
    expect(twice).toBe(once);
    expect(activeTotal(twice)).toBe(63000);
    expect(twice.orders[0].versions).toHaveLength(2);
    // the warehouse hears about the change exactly once
    expect(twice.slack.filter((p) => p.kind === 'order_updated')).toHaveLength(1);
  });

  it('discarding every later email with the same PO number loses the revision', () => {
    const d = withOps(seedDesign(), [
      { op: 'set_duplicate_policy', policy: 'ignore' },
      { op: 'set_change_policy', policy: 'discard' },
    ]);
    const run = runScenario(d, 'l3-pdf');
    expect(activeTotal(run)).toBe(42000);
    expect(reviewQueue(run, d)).toHaveLength(0);
    expect(run.results[2].outcome).toBe('revision_discarded');
  });

  it('identifying orders by sender makes the forward look like a new order', () => {
    const d = withOps(seedDesign(), [
      { op: 'set_identity', parts: ['po_number', 'sender'] },
      { op: 'set_duplicate_policy', policy: 'ignore' },
    ]);
    const run = runScenario(d, 'l3-pdf');
    expect(run.results[1].outcome).toBe('created_order');
    expect(run.results[1].warnings.join(' ')).toContain('who sent the email');
  });

  it('replaying the same design gives identical results, and the diff explains changes', () => {
    const seed = seedDesign();
    const a = runScenario(seed, 'l3-pdf', 1);
    const b = runScenario(seed, 'l3-pdf', 2);
    expect(b.orders).toEqual(a.orders);
    const fixed = withOps(seed, [
      { op: 'set_duplicate_policy', policy: 'ignore' },
      { op: 'set_change_policy', policy: 'apply' },
    ]);
    const c = runScenario(fixed, 'l3-pdf', 3);
    const diff = compareRuns(summarize(a, ''), summarize(c, ''));
    expect(diff.headline).toContain('$1,470.00');
    expect(diff.headline).toContain('$630.00');
    expect(diff.changes.map((x) => x.label)).toEqual(["Marcus's forward", "Dana's revision"]);
  });

  it('the source document display changes with the design', () => {
    const d = withOps(seedDesign(), [{ op: 'set_source_document', display: 'beside' }]);
    expect(d.recordLayout.sourceDocument).toBe('beside');
  });
});

describe('Lesson 2: what the business needs to remember', () => {
  it('a flat model drops lines and undercounts outstanding FS-22', () => {
    const d = seedDesign();
    const run = runScenario(d, 'l2-model');
    const ans = outstandingUnits(run, d, 'FS-22');
    expect(ans.answer).toBe(10);
    expect(run.results.some((r) => r.warnings.some((w) => w.includes("weren't recorded")))).toBe(true);
  });

  it('the reference model represents multi-line orders and answers 22', () => {
    const d = withOps(seedDesign(), reference(2));
    const run = runScenario(d, 'l2-model');
    const saltbox = run.orders.find((o) => o.poNumber === '1182' && o.customerId === 'SAL-02')!;
    expect(saltbox.lines).toHaveLength(3);
    expect(outstandingUnits(run, d, 'FS-22').answer).toBe(22);
    const both1182 = run.orders.filter((o) => o.poNumber === '1182');
    expect(new Set(both1182.map((o) => o.key)).size).toBe(2);
  });

  it('identifying by PO number alone merges two customers once copies are ignored', () => {
    const d = withOps(seedDesign(), [{ op: 'set_duplicate_policy', policy: 'ignore' }, { op: 'set_change_policy', policy: 'apply' }]);
    const run = runScenario(d, 'l2-model');
    expect(run.orders.filter((o) => o.poNumber === '1182')).toHaveLength(1);
  });
});

describe('Lesson 4: put the work where people already are', () => {
  it('the operator can resolve the flagged orders and the manager view shows what is stuck', () => {
    const d = withOps(seedDesign(), reference(4));
    let run = runScenario(d, 'l4-desk');
    const now = '2026-11-23T11:00';
    const stuck = stuckOrders(run, now);
    expect(stuck.map((s) => s.order.poNumber).sort()).toEqual(['1190', '1195', '4488', '7781']);
    const view = d.views.find((v) => v.audience === 'manager')!;
    expect(viewOrders(run, view, now).map((o) => o.id).sort()).toEqual(stuck.map((s) => s.order.id).sort());

    for (const item of reviewQueue(run, d)) {
      const order = run.orders.find((o) => o.id === item.orderId)!;
      if (order.poNumber === '7781') {
        run = editLine(run, d, order.id, 0, 'qty', 6);
        run = approveReview(run, d, item.id);
      } else if (order.poNumber === '1195') run = approveReview(run, d, item.id);
      else run = rejectReview(run, d, item.id);
    }
    expect(reviewQueue(run, d)).toHaveLength(0);
    expect(run.orders.find((o) => o.poNumber === '7781')!.lines[0].qty).toBe(6);
    expect(run.orders.filter((o) => o.poNumber === '1190' && o.status !== 'rejected')).toHaveLength(1);
  });

  it('the manager cannot approve reviews', () => {
    const d = seedDesign();
    const run = runScenario(d, 'l4-desk');
    const item = reviewQueue(run, d)[0];
    expect(() => approveReview(run, d, item.id, 'manager')).toThrow();
  });
});

describe('Lesson 5: decide what AI gets to do', () => {
  it('with every AI permission on auto, the plausible wrong reads go straight through', () => {
    const d = seedDesign();
    const run = runScenario(d, 'l5-ai');
    expect(run.outbound.filter((m) => m.sentBy === 'ai' && m.commitment)).toHaveLength(1);
    const p1203 = run.orders.find((o) => o.poNumber === '1203')!;
    expect(p1203.status).toBe('active');
    expect(p1203.lines[0].unitPrice).toBe(480);
    expect(run.orders.find((o) => o.poNumber === '4495')!.lines[0].sku).toBe('IFC-05');
  });

  it('the reference permissions auto-create the clean order and send the rest to review', () => {
    const d = withOps(seedDesign(), reference(5));
    const run = runScenario(d, 'l5-ai');
    const byPo = (po: string) => run.orders.find((o) => o.poNumber === po)!;
    expect(byPo('1199').status).toBe('active');
    expect(byPo('7790').status).toBe('needs_review');
    expect(byPo('4495').status).toBe('needs_review');
    expect(byPo('1203').status).toBe('needs_review');
    expect(run.outbound.filter((m) => m.sentBy === 'ai')).toHaveLength(0);
    expect(run.reviews.some((r) => r.kind === 'delivery_question')).toBe(true);
    // repeatable
    expect(runScenario(d, 'l5-ai').reviews).toEqual(run.reviews);
  });
});

describe('Lesson 6: make it survive Monday', () => {
  it('a failed warehouse post can be retried without creating a duplicate order', () => {
    const d = withOps(seedDesign(), [...reference(2), ...reference(3)]);
    let run = runScenario(d, 'l6-monday');
    const failed = run.slack.find((p) => p.status === 'failed')!;
    expect(failed.channel).toBe('#warehouse');
    run = reprocessEvent(run, d, 'e6-1');
    expect(run.orders.filter((o) => o.poNumber === '1210')).toHaveLength(1);
    expect(run.slack.find((p) => p.id === failed.id)!.status).toBe('sent');
    // Retrying the post again changes nothing.
    const again = retryPost(run, failed.id);
    expect(again).toBe(run);
    // Northgate's PO 4502 is a separate order from Juniper's.
    expect(run.orders.filter((o) => o.poNumber === '4502' && o.status !== 'rejected').map((o) => o.customerId).sort()).toEqual([
      'JUN-01',
      'NOR-03',
    ]);
  });

  it('with the flawed duplicate rule, reprocessing creates a second order', () => {
    const d = seedDesign();
    let run = runScenario(d, 'l6-monday');
    run = reprocessEvent(run, d, 'e6-1');
    expect(run.orders.filter((o) => o.poNumber === '1210')).toHaveLength(2);
  });

  it('ignoring forwards loses an order that only Marcus received', () => {
    const d = withOps(seedDesign(), [...reference(2), ...reference(3), { op: 'set_forward_policy', policy: 'ignore' }]);
    const run = runScenario(d, 'l6-monday');
    expect(run.orders.some((o) => o.customerId === 'NOR-03')).toBe(false);
    expect(run.results.find((r) => r.eventId === 'e6-4')!.warnings[0]).toContain('only copy');
  });
});
