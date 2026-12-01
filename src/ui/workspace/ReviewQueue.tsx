import { useState } from 'react';
import { customerById } from '../../../content/case/company';
import { emailById } from '../../../content/case/emails';
import { approveReview, capabilities, editLine, orderTotal, rejectReview, reviewQueue } from '../../engine/engine';
import { age, fmtDateTime, linesTotal, money } from '../../engine/format';
import type { ReviewItem } from '../../engine/types';
import { Empty, Icon, Pill, StatusBadge } from '../common';
import { useLesson } from '../lesson/LessonContext';
import { DocumentBody } from './DocumentView';

const KIND_LABEL: Record<ReviewItem['kind'], string> = {
  revision: 'Revised PO',
  possible_duplicate: 'Possible copy',
  new_order_check: 'New order check',
  uncertain_value: 'Hard to read',
  unknown_sku: 'Unknown product code',
  price_mismatch: 'Price differs from catalog',
  unusual_quantity: 'Unusual quantity',
  delivery_question: 'Delivery date question',
  manual_flag: 'Flagged by a person',
};

function actionsFor(item: ReviewItem): [string, string] {
  switch (item.kind) {
    case 'revision':
      return ['Apply change', 'Keep current order'];
    case 'possible_duplicate':
      return ['It’s a separate order', 'It’s a copy — reject'];
    case 'delivery_question':
      return ['Send this reply', 'Close without replying'];
    default:
      return item.expected?.action === 'reject' ? ['Approve order', 'Reject as a copy'] : ['Approve order', 'Reject order'];
  }
}

export function ReviewQueue() {
  const { run, design, role, scenario, act, openDoc } = useLesson();
  const [sel, setSel] = useState<string>();
  const [err, setErr] = useState<string>();
  if (!run || !scenario) return <Empty>Run incoming orders to fill the review queue.</Empty>;
  const queue = reviewQueue(run, design);
  const resolved = run.reviews.filter((r) => r.status !== 'open');
  const item = queue.find((r) => r.id === sel) ?? queue[0];
  const canAct = design.permissions[role].includes('approve_reviews');
  const canSee = design.permissions[role].includes('see_review_queue');
  const beside = design.recordLayout.sourceDocument === 'beside';
  const caps = capabilities(design);

  if (!canSee) return <Empty>The {role === 'manager' ? 'manager' : 'order desk'} role can’t see the review queue in this workspace.</Empty>;

  return (
    <div className="review">
      <div className="review-list">
        <div className="pane-title">
          <Icon name="flag" /> Waiting for a person <span className="muted">· {queue.length}</span>
          <span className="muted small"> · {design.reviewQueue.sort === 'oldest_first' ? 'oldest first' : design.reviewQueue.sort === 'newest_first' ? 'newest first' : 'largest first'}</span>
        </div>
        {queue.length === 0 && <Empty>Nothing is waiting. {resolved.length ? `${resolved.length} resolved.` : ''}</Empty>}
        <ul className="plain" role="listbox" aria-label="Review queue">
          {queue.map((r) => {
            const o = run.orders.find((x) => x.id === r.orderId)!;
            return (
              <li key={r.id}>
                <button role="option" aria-selected={item?.id === r.id} className={`queue-row ${item?.id === r.id ? 'selected' : ''}`} onClick={() => setSel(r.id)}>
                  <div className="queue-row-top">
                    <strong>{caps.customersLinked ? customerById(o.customerId).name : o.customerAsWritten}</strong>
                    <span className="muted small">waiting {age(r.createdAt, scenario.now)}</span>
                  </div>
                  <div className="small">
                    PO {o.poNumber} · {KIND_LABEL[r.kind]}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
        {resolved.length > 0 && (
          <details className="resolved">
            <summary>{resolved.length} resolved</summary>
            <ul className="plain small">
              {resolved.map((r) => (
                <li key={r.id}>
                  <Pill tone={r.status === 'approved' ? 'ok' : 'muted'} icon={r.status === 'approved' ? 'check' : 'x'}>
                    {r.status === 'approved' ? 'Approved' : 'Rejected'}
                  </Pill>{' '}
                  PO {run.orders.find((o) => o.id === r.orderId)?.poNumber}: {r.resolution ?? r.reason}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <div className="review-detail">
        {item ? (
          (() => {
            const o = run.orders.find((x) => x.id === item.orderId)!;
            const [yes, no] = actionsFor(item);
            const msg = item.messageId ? emailById(item.messageId) : undefined;
            const docId = msg?.attachments[0] ?? o.sourceDocId;
            return (
              <article aria-label="Review item">
                <div className="review-head">
                  <Pill tone="warn" icon="flag">
                    {KIND_LABEL[item.kind]}
                  </Pill>
                  <h3>
                    PO {o.poNumber} · {caps.customersLinked ? customerById(o.customerId).name : o.customerAsWritten}
                  </h3>
                  <StatusBadge status={o.status} />
                </div>
                <p className="reason">{item.reason}</p>
                <p className="muted small">
                  Waiting since {fmtDateTime(item.createdAt)} ({age(item.createdAt, scenario.now)})
                </p>
                <div className={beside ? 'review-split' : ''}>
                  <div>
                    {item.proposedLines ? (
                      <table className="grid compact">
                        <caption className="sr-only">Proposed change</caption>
                        <thead>
                          <tr>
                            <th scope="col">Item</th>
                            <th scope="col" className="num">
                              Now
                            </th>
                            <th scope="col" className="num">
                              Proposed
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {item.proposedLines.map((l, i) => (
                            <tr key={i}>
                              <td className="mono">{l.sku}</td>
                              <td className="num">{o.lines.find((x) => x.sku === l.sku)?.qty ?? '—'}</td>
                              <td className="num strong">{l.qty}</td>
                            </tr>
                          ))}
                          <tr>
                            <td>Total</td>
                            <td className="num">{money(orderTotal(o))}</td>
                            <td className="num strong">{money(linesTotal(item.proposedLines))}</td>
                          </tr>
                        </tbody>
                      </table>
                    ) : (
                      <table className="grid compact">
                        <caption className="sr-only">Order lines</caption>
                        <thead>
                          <tr>
                            <th scope="col">Item</th>
                            <th scope="col" className="num">
                              Qty
                            </th>
                            <th scope="col" className="num">
                              Unit price
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {o.lines.map((l, i) => (
                            <tr key={i}>
                              <td className="mono">{l.sku}</td>
                              <td className="num">
                                <InlineNumber
                                  disabled={!design.permissions[role].includes('edit_orders')}
                                  label={`Quantity for ${l.sku}`}
                                  value={l.qty}
                                  onSave={(v) => setErr(act((r, d, ro) => editLine(r, d, o.id, i, 'qty', v, ro)))}
                                />
                              </td>
                              <td className="num">
                                <InlineNumber
                                  disabled={!design.permissions[role].includes('edit_orders')}
                                  label={`Unit price in dollars for ${l.sku}`}
                                  value={l.unitPrice / 100}
                                  step={0.01}
                                  onSave={(v) => setErr(act((r, d, ro) => editLine(r, d, o.id, i, 'unitPrice', Math.round(v * 100), ro)))}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    {item.draftReply && (
                      <div className="draft">
                        <div className="po-label">Draft reply (not sent)</div>
                        <p>{item.draftReply}</p>
                      </div>
                    )}
                    {msg && (
                      <p className="small">
                        <Icon name="mail" size={12} /> From {msg.from.name}: “{msg.body.split('\n').find((l) => l.trim().length > 25)?.trim() ?? msg.body.split('\n')[0]}”
                      </p>
                    )}
                    {!beside && (
                      <button className="btn small" onClick={() => openDoc(docId)}>
                        <Icon name="doc" size={14} /> Open the PDF
                      </button>
                    )}
                    <div className="review-actions">
                      <button className="btn primary" disabled={!canAct} onClick={() => setErr(act((r, d, ro) => approveReview(r, d, item.id, ro)))}>
                        <Icon name="check" /> {yes}
                      </button>
                      <button className="btn" disabled={!canAct} onClick={() => setErr(act((r, d, ro) => rejectReview(r, d, item.id, ro)))}>
                        <Icon name="x" /> {no}
                      </button>
                    </div>
                    {!canAct && <p className="muted small">The {role === 'manager' ? 'manager' : 'order desk'} role can look but can’t decide in this workspace.</p>}
                    {err && <p className="error small">{err}</p>}
                  </div>
                  {beside && (
                    <div className="review-doc">
                      <DocumentBody id={docId} />
                    </div>
                  )}
                </div>
              </article>
            );
          })()
        ) : resolved.length ? (
          (() => {
            const last = [...resolved].sort((a, b) => (a.resolvedAt ?? '').localeCompare(b.resolvedAt ?? '')).pop()!;
            const o = run.orders.find((x) => x.id === last.orderId)!;
            return (
              <div className="queue-done" role="status">
                <Icon name="check" size={20} />
                <h3>Nothing is waiting.</h3>
                <p>
                  Last decision, PO {o.poNumber}: {last.resolution ?? last.reason}
                </p>
                <p className="small muted">
                  Active orders now total {money(run.orders.filter((x) => x.status === 'active').reduce((s, x) => s + orderTotal(x), 0))}.
                </p>
              </div>
            );
          })()
        ) : (
          <Empty>Nothing is waiting for a person.</Empty>
        )}
      </div>
    </div>
  );
}

function InlineNumber({ value, onSave, label, step = 1, disabled }: { value: number; onSave: (v: number) => void; label: string; step?: number; disabled?: boolean }) {
  const show = (x: number) => (step < 1 ? x.toFixed(2) : String(x));
  const [v, setV] = useState(show(value));
  const [last, setLast] = useState(value);
  if (last !== value) {
    setLast(value);
    setV(show(value));
  }
  return (
    <form
      className="cell-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(Number(v));
      }}
    >
      <input aria-label={label} type="number" step={step} min={0} value={v} disabled={disabled} onChange={(e) => setV(e.target.value)} />
      {Number(v) !== value && (
        <button className="btn small" type="submit">
          Save
        </button>
      )}
    </form>
  );
}
