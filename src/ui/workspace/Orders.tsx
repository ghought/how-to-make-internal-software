import { useMemo, useState, type ReactNode } from 'react';
import { catalog, customerById } from '../../../content/case/company';
import { docById } from '../../../content/case/documents';
import { emailById } from '../../../content/case/emails';
import { seedDesign } from '../../../content/case/seed-workspace';
import { activeOrders, activeTotal, capabilities, editLine, editManual, orderTotal, runScenario } from '../../engine/engine';
import { fmtDate, fmtDateTime, linesText, money } from '../../engine/format';
import type { Design, Field, Order, RunState, Table } from '../../engine/types';
import { Empty, Icon, Pill, StatusBadge } from '../common';
import { useLesson } from '../lesson/LessonContext';
import { DocumentBody } from './DocumentView';

type Row = { id: string; orderId?: string; cells: Record<string, ReactNode>; order?: Order };

function rowsFor(design: Design, run: RunState, table: Table, openDoc: (id: string) => void): Row[] {
  const caps = capabilities(design);
  const tableById = (id?: string) => design.model.tables.find((t) => t.id === id);
  if (table.role === 'orders') {
    return run.orders.map((o) => {
      const cells: Record<string, ReactNode> = {};
      const first = o.lines[0];
      for (const f of table.fields) {
        switch (f.binding) {
          case 'po_number':
            cells[f.id] = <span className="mono strong">{o.poNumber}</span>;
            break;
          case 'customer':
            cells[f.id] =
              f.type === 'link' && caps.customersLinked ? (
                <span className="link-chip">{customerById(o.customerId).name}</span>
              ) : (
                o.customerAsWritten
              );
            break;
          case 'order_total':
            cells[f.id] = <span className="num">{money(orderTotal(o))}</span>;
            break;
          case 'status':
            cells[f.id] = <StatusBadge status={o.status} />;
            break;
          case 'received_at':
            cells[f.id] = <span className="nowrap">{fmtDateTime(o.receivedAt)}</span>;
            break;
          case 'requested_delivery':
            cells[f.id] = o.requestedDelivery ? fmtDate(o.requestedDelivery) : '—';
            break;
          case 'source_document':
            cells[f.id] = (
              <button
                className="link-btn small"
                onClick={(e) => {
                  e.stopPropagation();
                  openDoc(o.sourceDocId);
                }}
              >
                <Icon name="doc" size={12} /> {docById(o.sourceDocId).filename}
              </button>
            );
            break;
          case 'messages':
            cells[f.id] = `${o.messageIds.length} email${o.messageIds.length === 1 ? '' : 's'}`;
            break;
          case 'review_reason':
            cells[f.id] = <span className="small">{o.holdReason ?? o.reviewReason ?? ''}</span>;
            break;
          case 'sku':
            cells[f.id] = (
              <span className="mono">
                {first?.sku}
                {o.droppedLines.length > 0 && (
                  <span className="dropped" title={`${linesText(o.droppedLines)} not recorded`}>
                    {' '}
                    <Icon name="alert" size={12} /> +{o.droppedLines.length} not recorded
                  </span>
                )}
              </span>
            );
            break;
          case 'product':
            cells[f.id] = first?.description;
            break;
          case 'quantity':
            cells[f.id] = <span className="num">{first?.qty}</span>;
            break;
          case 'unit_price':
            cells[f.id] = <span className="num">{first ? money(first.unitPrice) : ''}</span>;
            break;
          default:
            cells[f.id] = f.type === 'link' ? <span className="muted small">{tableById(f.linkTo)?.name} (not linked)</span> : o.manual[f.id] ?? '';
        }
      }
      return { id: o.id, orderId: o.id, cells, order: o };
    });
  }
  if (table.role === 'line_items') {
    if (!caps.lineItems) return [];
    return run.orders.flatMap((o) =>
      o.lines.map((l, i) => {
        const cells: Record<string, ReactNode> = {};
        for (const f of table.fields) {
          cells[f.id] =
            f.binding === 'order' ? (
              <span className="link-chip">PO {o.poNumber}</span>
            ) : f.binding === 'sku' ? (
              <span className="mono">{l.sku}</span>
            ) : f.binding === 'product' ? (
              l.description
            ) : f.binding === 'quantity' ? (
              <span className="num">{l.qty}</span>
            ) : f.binding === 'unit_price' ? (
              <span className="num">{money(l.unitPrice)}</span>
            ) : f.binding === 'line_total' ? (
              <span className="num">{money(l.qty * l.unitPrice)}</span>
            ) : (
              ''
            );
        }
        return { id: `${o.id}-${i}`, orderId: o.id, cells };
      }),
    );
  }
  if (table.role === 'customers') {
    const ids = [...new Set(run.orders.map((o) => o.customerId))];
    return ids.map((id) => {
      const c = customerById(id);
      const cells: Record<string, ReactNode> = {};
      for (const f of table.fields) {
        cells[f.id] = f.binding === 'customer_name' ? c.name : f.binding === 'email_domain' ? c.domain : f.binding === 'account_code' ? <span className="mono">{c.id}</span> : '';
      }
      return { id, cells };
    });
  }
  return catalog.map((p) => {
    const cells: Record<string, ReactNode> = {};
    for (const f of table.fields) {
      cells[f.id] =
        f.binding === 'sku' ? <span className="mono">{p.sku}</span> : f.binding === 'product' ? p.name : f.binding === 'list_price' ? <span className="num">{money(p.price)}</span> : '';
    }
    return { id: p.sku, cells };
  });
}

function isNum(f: Field) {
  return f.type === 'money' || f.type === 'number';
}

export function Totals({ run }: { run: RunState }) {
  const open = run.reviews.filter((r) => r.status === 'open').length;
  return (
    <div className="totals" aria-live="polite">
      <span>
        <strong>{activeOrders(run).length}</strong> active order{activeOrders(run).length === 1 ? '' : 's'}
      </span>
      <span className="sep">·</span>
      <span>
        <strong>{money(activeTotal(run))}</strong> active total
      </span>
      {open > 0 && (
        <>
          <span className="sep">·</span>
          <Pill tone="warn" icon="flag">
            {open} waiting for review
          </Pill>
        </>
      )}
    </div>
  );
}

export function Orders() {
  const { n, design, run: lessonRun, selectedOrder, selectOrder, openDoc, config } = useLesson();
  // Lesson 1 shows Marcus's tracker as it stands on Tuesday morning, read-only.
  const l1Run = useMemo(() => (n === 1 ? runScenario(seedDesign(), 'l3-pdf') : undefined), [n]);
  const run = l1Run ?? lessonRun;
  const d = n === 1 ? seedDesign() : design;
  const [tableId, setTableId] = useState(d.model.tables[0].id);
  const table = d.model.tables.find((t) => t.id === tableId) ?? d.model.tables[0];
  const rows = useMemo(() => (run ? rowsFor(d, run, table, openDoc) : []), [run, d, table, openDoc]);

  if (!run) {
    return <Empty>No orders yet. Press “Run incoming orders” to process the inbox{config.scenario ? '' : ''}.</Empty>;
  }
  const order = selectedOrder ? run.orders.find((o) => o.id === selectedOrder) : undefined;
  if (order) return <RecordDetail order={order} run={run} readOnly={n === 1} />;

  const caps = capabilities(d);
  return (
    <div className="orders">
      {n === 1 && (
        <p className="callout">
          <Icon name="table" /> This is the order tracker Marcus set up last month, as it looks on Tuesday morning. You can look, but you’ll change it in later lessons.
        </p>
      )}
      <div className="orders-head">
        <div className="subtabs" role="tablist" aria-label="Tables">
          {d.model.tables.map((t) => (
            <button key={t.id} role="tab" aria-selected={t.id === table.id} className={t.id === table.id ? 'on' : ''} onClick={() => setTableId(t.id)}>
              {t.name}
            </button>
          ))}
        </div>
        <Totals run={run} />
      </div>
      {table.role === 'line_items' && !caps.lineItems && (
        <p className="callout warn">
          <Icon name="alert" /> {table.name} isn’t linked to Orders with a product and quantity yet, so nothing is stored here.
        </p>
      )}
      <div className="table-wrap" tabIndex={0} aria-label={`${table.name} table`}>
        <table className="grid">
          <thead>
            <tr>
              {table.fields.map((f) => (
                <th key={f.id} scope="col" className={isNum(f) ? 'num' : ''}>
                  {f.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.id}
                className={r.orderId ? 'clickable' : ''}
                tabIndex={r.orderId ? 0 : undefined}
                onClick={() => r.orderId && selectOrder(r.orderId)}
                onKeyDown={(e) => {
                  if (r.orderId && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    selectOrder(r.orderId);
                  }
                }}
                aria-label={r.order ? `Open order PO ${r.order.poNumber}, ${customerById(r.order.customerId).name}` : undefined}
              >
                {table.fields.map((f) => (
                  <td key={f.id} className={isNum(f) ? 'num' : ''}>
                    {r.cells[f.id]}
                  </td>
                ))}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={table.fields.length || 1} className="muted">
                  No records.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {table.role === 'orders' && rows.length > 0 && <p className="muted small">Select an order to open it.</p>}
    </div>
  );
}

export function RecordDetail({ order, run, readOnly }: { order: Order; run: RunState; readOnly?: boolean }) {
  const { design, selectOrder, openDoc, act, setTab, n } = useLesson();
  const d = n === 1 ? seedDesign() : design;
  const caps = capabilities(d);
  const ordersTable = d.model.tables.find((t) => t.role === 'orders')!;
  const manualFields = ordersTable.fields.filter((f) => !f.binding);
  const beside = d.recordLayout.sourceDocument === 'beside';
  const reviews = run.reviews.filter((r) => r.orderId === order.id);
  const [err, setErr] = useState<string>();
  const [docTab, setDocTab] = useState<'fields' | 'doc'>('fields');
  const docIds = [...new Set(order.messageIds.flatMap((m) => emailById(m).attachments))];
  const [docId, setDocId] = useState(order.sourceDocId);

  const fields = (
    <div className="record-fields">
      <dl className="kv">
        <dt>Customer</dt>
        <dd>{caps.customersLinked ? <span className="link-chip">{customerById(order.customerId).name}</span> : order.customerAsWritten}</dd>
        <dt>PO number</dt>
        <dd className="mono">{order.poNumber}</dd>
        <dt>Status</dt>
        <dd>
          <StatusBadge status={order.status} />
        </dd>
        <dt>Received</dt>
        <dd>{fmtDateTime(order.receivedAt)}</dd>
        {order.requestedDelivery && (
          <>
            <dt>Deliver by</dt>
            <dd>{fmtDate(order.requestedDelivery)}</dd>
          </>
        )}
        <dt>Total</dt>
        <dd className="strong">{money(orderTotal(order))}</dd>
        {(order.reviewReason || order.holdReason) && (
          <>
            <dt>Why</dt>
            <dd>{order.holdReason ?? order.reviewReason}</dd>
          </>
        )}
      </dl>

      <h4>{caps.lineItems ? 'Line items' : 'Product'}</h4>
      <table className="grid compact">
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col">Description</th>
            <th scope="col" className="num">
              Qty
            </th>
            <th scope="col" className="num">
              Unit price
            </th>
          </tr>
        </thead>
        <tbody>
          {order.lines.map((l, i) => (
            <tr key={i}>
              <td className="mono">{l.sku}</td>
              <td>{l.description}</td>
              <td className="num">
                {readOnly ? (
                  l.qty
                ) : (
                  <NumberEdit
                    label={`Quantity, line ${i + 1}`}
                    value={l.qty}
                    onSave={(v) => setErr(act((r, dd, role) => editLine(r, dd, order.id, i, 'qty', v, role)))}
                  />
                )}
              </td>
              <td className="num">
                {readOnly ? (
                  money(l.unitPrice)
                ) : (
                  <NumberEdit
                    label={`Unit price in dollars, line ${i + 1}`}
                    value={l.unitPrice / 100}
                    step={0.01}
                    format={(v) => money(Math.round(v * 100))}
                    onSave={(v) => setErr(act((r, dd, role) => editLine(r, dd, order.id, i, 'unitPrice', Math.round(v * 100), role)))}
                  />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {order.droppedLines.length > 0 && (
        <p className="callout warn small">
          <Icon name="alert" /> The PO also lists {linesText(order.droppedLines)}. Your Orders table holds one product per order, so {order.droppedLines.length === 1 ? 'it wasn’t' : 'they weren’t'} recorded.
        </p>
      )}
      {err && <p className="error small">{err}</p>}

      {manualFields.length > 0 && (
        <>
          <h4>Your fields</h4>
          <dl className="kv">
            {manualFields.map((f) => (
              <ManualField key={f.id} field={f} value={order.manual[f.id] ?? ''} readOnly={readOnly} onSave={(v) => act((r, _d, role) => editManual(r, order.id, f.id, v, role))} />
            ))}
          </dl>
        </>
      )}

      {reviews.length > 0 && (
        <>
          <h4>Review</h4>
          <ul className="plain">
            {reviews.map((r) => (
              <li key={r.id}>
                <Pill tone={r.status === 'open' ? 'warn' : r.status === 'approved' ? 'ok' : 'muted'} icon={r.status === 'open' ? 'flag' : 'check'}>
                  {r.status === 'open' ? 'Waiting' : r.status === 'approved' ? 'Approved' : 'Rejected'}
                </Pill>{' '}
                {r.reason}
                {r.status === 'open' && !readOnly && (
                  <>
                    {' '}
                    <button className="link-btn small" onClick={() => setTab('review')}>
                      Open in review queue
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      <h4>Emails on this order</h4>
      <ul className="plain">
        {order.messageIds.map((m) => {
          const e = emailById(m);
          return (
            <li key={m}>
              <Icon name="mail" size={12} /> {fmtDateTime(e.date)} · {e.from.name} · {e.subject}{' '}
              {e.attachments[0] && (
                <button className="link-btn small" onClick={() => (beside ? setDocId(e.attachments[0]) : openDoc(e.attachments[0]))}>
                  {beside ? 'Show PDF' : 'Open PDF'}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {order.versions.length > 1 && (
        <>
          <h4>History</h4>
          <ol className="plain">
            {order.versions.map((v, i) => (
              <li key={i}>
                {fmtDateTime(v.at)} · {v.note}: {linesText(v.lines)} ({money(v.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0))})
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );

  return (
    <div className="record">
      <div className="record-head">
        <button className="btn ghost small" onClick={() => selectOrder(undefined)}>
          ← All orders
        </button>
        <h3>
          PO {order.poNumber} · {caps.customersLinked ? customerById(order.customerId).name : order.customerAsWritten}
        </h3>
        {!beside && (
          <button className="btn small" onClick={() => openDoc(order.sourceDocId)}>
            <Icon name="doc" size={14} /> Open source PDF
          </button>
        )}
      </div>
      {beside ? (
        <>
          <div className="mobile-only subtabs" role="tablist" aria-label="Record view">
            <button role="tab" aria-selected={docTab === 'fields'} className={docTab === 'fields' ? 'on' : ''} onClick={() => setDocTab('fields')}>
              Fields
            </button>
            <button role="tab" aria-selected={docTab === 'doc'} className={docTab === 'doc' ? 'on' : ''} onClick={() => setDocTab('doc')}>
              Original PDF
            </button>
          </div>
          <div className={`record-split show-${docTab}`}>
            {fields}
            <div className="record-doc">
              {docIds.length > 1 && (
                <div className="subtabs small" role="tablist" aria-label="Documents">
                  {docIds.map((id) => (
                    <button key={id} role="tab" aria-selected={docId === id} className={docId === id ? 'on' : ''} onClick={() => setDocId(id)}>
                      {docById(id).filename}
                    </button>
                  ))}
                </div>
              )}
              <DocumentBody id={docId} />
            </div>
          </div>
        </>
      ) : (
        fields
      )}
    </div>
  );
}

function NumberEdit({ value, onSave, label, step = 1, format }: { value: number; onSave: (v: number) => void; label: string; step?: number; format?: (v: number) => string }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(String(value));
  if (!editing) {
    return (
      <button className="cell-edit" onClick={() => { setV(String(value)); setEditing(true); }} aria-label={`${label}: ${format ? format(value) : value}. Edit`}>
        {format ? format(value) : value}
        <Icon name="build" size={11} />
      </button>
    );
  }
  return (
    <form
      className="cell-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(Number(v));
        setEditing(false);
      }}
    >
      <input aria-label={label} type="number" step={step} min={0} value={v} onChange={(e) => setV(e.target.value)} autoFocus onKeyDown={(e) => e.key === 'Escape' && setEditing(false)} />
      <button className="btn small primary" type="submit">
        Save
      </button>
    </form>
  );
}

function ManualField({ field, value, onSave, readOnly }: { field: Field; value: string; onSave: (v: string) => void; readOnly?: boolean }) {
  const [v, setV] = useState(value);
  return (
    <>
      <dt>
        <label htmlFor={`mf-${field.id}`}>{field.name}</label>
      </dt>
      <dd>
        {readOnly ? (
          value || '—'
        ) : (
          <input
            id={`mf-${field.id}`}
            className="input small"
            value={v}
            onChange={(e) => setV(e.target.value)}
            onBlur={() => v !== value && onSave(v)}
            placeholder="Add a value"
          />
        )}
      </dd>
    </>
  );
}
