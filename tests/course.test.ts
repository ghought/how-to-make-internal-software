import { describe, expect, it } from 'vitest';
import { evaluate } from '../src/course/checks';
import { exportMarkdown, handoffDraft } from '../src/course/exportMd';
import { reference } from '../src/course/reference';
import { approveReview, editLine, rejectReview, reprocessEvent, reviewQueue } from '../src/engine/engine';
import { applyOperations, OperationError } from '../src/engine/operations';
import {
  applyDesignChange,
  freshState,
  migrate,
  runIncoming,
  setRun,
  undoLast,
  type CourseState,
} from '../src/state/state';
import { seedDesign } from '../content/case/seed-workspace';
import { lessonConfigs } from '../content/lessons/config';
import { lessons, section } from '../src/course/content';

function adopt(s: CourseState, n: number) {
  return applyDesignChange(s, reference(n, s.design), `reference ${n}`, n).state;
}

describe('lesson content', () => {
  it('every lesson has an intro of 100–180 words and all required sections', () => {
    expect(lessons).toHaveLength(6);
    for (const l of lessons) {
      const words = section(l, 'Intro').split(/\s+/).filter(Boolean).length;
      expect(words).toBeGreaterThanOrEqual(100);
      expect(words).toBeLessThanOrEqual(180);
      for (const s of ['Assignment', 'Evidence', 'Check', 'How I’d build it', 'When I’d change it']) {
        expect(section(l, s).length, `${l.n} ${s}`).toBeGreaterThan(20);
      }
    }
  });

  it('every guided suggestion applies cleanly to the seed and to the reference path', () => {
    for (const cfg of lessonConfigs) {
      for (const sug of cfg.suggestions) {
        const ops = sug.ops(seedDesign());
        if (ops.length) expect(() => applyOperations(seedDesign(), ops), sug.id).not.toThrow();
      }
    }
  });
});

describe('builder operation validation', () => {
  it('rejects unknown operations and malformed shapes without changing anything', () => {
    const d = seedDesign();
    expect(() => applyOperations(d, [{ op: 'run_sql', sql: 'DROP TABLE orders' }])).toThrow(OperationError);
    expect(() => applyOperations(d, [{ op: 'set_duplicate_policy', policy: 'maybe' }])).toThrow(OperationError);
    expect(() => applyOperations(d, [])).toThrow(OperationError);
    expect(() => applyOperations(d, 'set everything')).toThrow(OperationError);
  });

  it('applies a batch atomically: one bad operation means no change', () => {
    const d = seedDesign();
    expect(() =>
      applyOperations(d, [
        { op: 'set_duplicate_policy', policy: 'ignore' },
        { op: 'add_field', table: 'Nonexistent', field: { name: 'X', type: 'text' } },
      ]),
    ).toThrow(/no table called/);
    expect(d.rules.duplicates).toBe('create_new');
  });

  it('enforces model invariants with plain-English reasons', () => {
    const d = seedDesign();
    expect(() => applyOperations(d, [{ op: 'remove_field', table: 'Orders', field: 'PO number' }])).toThrow(/recognizes orders by PO number/);
    expect(() => applyOperations(d, [{ op: 'add_table', name: 'More orders', role: 'orders' }])).toThrow(/already has an Orders table/);
    expect(() =>
      applyOperations(d, [{ op: 'add_table', name: 'Lines', role: 'line_items', fields: [{ name: 'Order', type: 'text', binding: 'order' }] }]),
    ).toThrow(/link field/);
    expect(() => applyOperations(d, [{ op: 'add_field', table: 'Orders', field: { name: 'Email domain', type: 'text', binding: 'email_domain' } }])).toThrow(
      /belongs on another table/,
    );
  });

  it('resolves tables and fields by name, case-insensitively', () => {
    const { design } = applyOperations(seedDesign(), [{ op: 'rename_field', table: 'orders', field: 'qty', name: 'Quantity' }]);
    expect(design.model.tables[0].fields.find((f) => f.binding === 'quantity')?.name).toBe('Quantity');
  });

  it('normalizes channel names and dedupes includes', () => {
    const { design } = applyOperations(seedDesign(), [
      { op: 'add_notification', trigger: 'needs_attention', channel: 'Orders', includes: ['customer', 'customer', 'po_number'] },
    ]);
    const n = design.notifications.find((x) => x.trigger === 'needs_attention')!;
    expect(n.channel).toBe('#orders');
    expect(n.includes).toEqual(['customer', 'po_number']);
  });
});

describe('state: undo, replay, persistence', () => {
  it('undo restores the previous design and marks the run stale again', () => {
    let s = freshState('course');
    s = runIncoming(s, 'l3-pdf');
    s = applyDesignChange(s, [{ op: 'set_duplicate_policy', policy: 'ignore' }], 'copies', 3).state;
    s = runIncoming(s, 'l3-pdf');
    expect(s.runs['l3-pdf']!.history).toHaveLength(2);
    const { state: u, undone } = undoLast(s);
    expect(undone?.descriptions[0]).toMatch(/attached/);
    expect(u.design.rules.duplicates).toBe('create_new');
    expect(u.design.version).toBeGreaterThan(s.design.version);
    expect(evaluate(3, u).checks[0].pass).toBe(false); // stale
  });

  it('replay keeps prior run summaries for comparison', () => {
    let s = freshState('course');
    s = runIncoming(s, 'l3-pdf');
    s = runIncoming(s, 'l3-pdf');
    const h = s.runs['l3-pdf']!.history;
    expect(h.map((x) => x.activeTotal)).toEqual([147000, 147000]);
    expect(h[1].designNote).toBe('Same design as the previous run');
  });

  it('round-trips through JSON (refresh) and migrates older/invalid saves safely', () => {
    let s = freshState('course');
    s = runIncoming(s, 'l3-pdf');
    const restored = migrate(JSON.parse(JSON.stringify(s)))!;
    expect(restored.runs['l3-pdf']!.current!.orders).toHaveLength(3);
    expect(migrate({ schemaVersion: 99 })).toBeNull();
    expect(migrate('garbage')).toBeNull();
    const partial = migrate({ schemaVersion: 1, kind: 'course' })!;
    expect(partial.design.model.tables).toHaveLength(1);
  });

  it('the sample and the course use separate state', () => {
    expect(freshState('sample').kind).toBe('sample');
    expect(freshState('course').kind).toBe('course');
  });
});

describe('lesson completion paths', () => {
  it('lesson 1: interview both coworkers, find the forwarding, write a brief', () => {
    let s = freshState('course');
    expect(evaluate(1, s).complete).toBe(false);
    s = {
      ...s,
      interviews: {
        rosa: [{ from: 'learner', text: 'What goes wrong?' }],
        marcus: [{ from: 'learner', text: 'How do orders reach you?' }],
      },
      discoveries: ['m_forward'],
      brief: {
        user: 'Rosa, operations manager',
        problem: 'The same PO arrives more than once and gets counted twice.',
        change: 'Recognize copies of a PO and show revisions for review.',
        measure: 'Zero double-counted orders in a week.',
      },
    };
    expect(evaluate(1, s).complete).toBe(true);
    // A vague measure doesn't pass.
    expect(evaluate(1, { ...s, brief: { ...s.brief, measure: 'Things get better' } }).complete).toBe(false);
  });

  it('lesson 2: line items + customer identity + answering the FS-22 question', () => {
    let s = freshState('course');
    s = runIncoming(s, 'l2-model');
    s = { ...s, l2Asked: ['FS-22'] };
    expect(evaluate(2, s).complete).toBe(false);
    s = adopt(s, 2);
    s = runIncoming(s, 'l2-model');
    expect(evaluate(2, s).complete).toBe(true);
  });

  it('lesson 3 (course): the review path completes after approval; the discard rule fails', () => {
    let s = freshState('course');
    s = runIncoming(s, 'l3-pdf');
    s = applyDesignChange(s, [{ op: 'set_duplicate_policy', policy: 'ignore' }, { op: 'set_change_policy', policy: 'discard' }], 'skip', 3).state;
    s = runIncoming(s, 'l3-pdf');
    const ev = evaluate(3, s);
    expect(ev.checks.find((c) => c.id === 'revision')!.pass).toBe(false);
    expect(ev.complete).toBe(false);

    s = adopt(s, 3);
    s = runIncoming(s, 'l3-pdf');
    const mid = evaluate(3, s);
    expect(mid.checks.find((c) => c.id === 'revision')!.pass).toBe(true);
    expect(mid.checks.find((c) => c.id === 'total')!.pass).toBe(false);
    expect(mid.notes.join(' ')).toMatch(/send revisions to a person/);
    const run = s.runs['l3-pdf']!.current!;
    s = setRun(s, 'l3-pdf', approveReview(run, s.design, reviewQueue(run, s.design)[0].id));
    expect(evaluate(3, s).complete).toBe(true);
  });

  it('lesson 3: auto-apply completes immediately and gets different feedback', () => {
    let s = freshState('course');
    s = applyDesignChange(s, [{ op: 'set_duplicate_policy', policy: 'ignore' }, { op: 'set_change_policy', policy: 'apply' }], 'apply', 3).state;
    s = runIncoming(s, 'l3-pdf');
    const ev = evaluate(3, s);
    expect(ev.complete).toBe(true);
    expect(ev.notes.join(' ')).toMatch(/apply revisions automatically/);
  });

  it('lesson 3: copies sent to review still keep the emails together', () => {
    let s = freshState('course');
    s = applyDesignChange(s, [{ op: 'set_duplicate_policy', policy: 'review' }, { op: 'set_change_policy', policy: 'apply' }], 'x', 3).state;
    s = runIncoming(s, 'l3-pdf');
    const ev = evaluate(3, s);
    expect(ev.checks.find((c) => c.id === 'history')!.pass).toBe(true);
    let run = s.runs['l3-pdf']!.current!;
    const dup = run.reviews.find((r) => r.kind === 'possible_duplicate')!;
    run = rejectReview(run, s.design, dup.id);
    s = setRun(s, 'l3-pdf', run);
    expect(evaluate(3, s).complete).toBe(true);
  });

  it('lesson 4: operator clears the queue correctly and the manager opens the stuck view', () => {
    let s = freshState('course');
    s = adopt(s, 4);
    s = runIncoming(s, 'l4-desk');
    let run = s.runs['l4-desk']!.current!;
    for (const item of reviewQueue(run, s.design)) {
      const o = run.orders.find((x) => x.id === item.orderId)!;
      if (o.poNumber === '7781') {
        run = editLine(run, s.design, o.id, 0, 'qty', 6);
        run = approveReview(run, s.design, item.id);
      } else if (o.poNumber === '1195') run = approveReview(run, s.design, item.id);
      else run = rejectReview(run, s.design, item.id);
    }
    s = setRun(s, 'l4-desk', run);
    expect(evaluate(4, s).checks.find((c) => c.id === 'operator')!.pass).toBe(true);
    expect(evaluate(4, s).complete).toBe(false);
    const view = s.design.views.find((v) => v.filter === 'needs_attention')!;
    s = { ...s, l4: { role: 'manager', managerOpened: view.id } };
    expect(evaluate(4, s).complete).toBe(true);
  });

  it('lesson 4: a thin Slack alert fails the context check', () => {
    let s = freshState('course');
    s = applyDesignChange(s, [{ op: 'add_notification', trigger: 'needs_attention', channel: '#orders', includes: ['link'] }], 'thin', 4).state;
    expect(evaluate(4, s).checks.find((c) => c.id === 'context')!.pass).toBe(false);
  });

  it('lesson 5: the reference permissions pass every fixture; all-auto fails four of five', () => {
    let s = freshState('course');
    s = runIncoming(s, 'l5-ai');
    const fails = evaluate(5, s).checks.filter((c) => !c.pass).map((c) => c.id);
    expect(fails).toEqual(['po-7790', 'po-4495', 'po-3318', 'po-1203']);
    s = adopt(s, 5);
    s = runIncoming(s, 'l5-ai');
    expect(evaluate(5, s).complete).toBe(true);
  });

  it('lesson 6: run Monday, retry the failure safely, write a handoff', () => {
    let s = freshState('course');
    s = adopt(s, 2);
    s = adopt(s, 3);
    s = adopt(s, 6);
    s = runIncoming(s, 'l6-monday');
    expect(evaluate(6, s).checks.find((c) => c.id === 'warehouse')!.pass).toBe(false);
    const run = s.runs['l6-monday']!.current!;
    s = setRun(s, 'l6-monday', reprocessEvent(run, s.design, 'e6-1'));
    s = { ...s, l6: { retried: true }, handoff: handoffDraft(s.design) };
    const ev = evaluate(6, s);
    expect(ev.checks.filter((c) => !c.pass)).toEqual([]);
    expect(ev.complete).toBe(true);
    const md = exportMarkdown(s);
    expect(md).toContain('## Workflow brief');
    expect(md).toContain('## Data model');
    expect(md).toContain('## Rules');
    expect(md).toContain('## Test results');
    expect(md).toContain('## Handoff');
  });
});
