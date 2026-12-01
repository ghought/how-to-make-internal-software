// Smaller workspace surfaces: Slack, saved views, rules, the data model, "ask your data",
// Rosa's spreadsheet, the AI decisions table, and the handoff.

import { useEffect, useMemo, useState } from 'react';
import { catalog, customerById } from '../../../content/case/company';
import { emailById } from '../../../content/case/emails';
import { rosaSheet } from '../../../content/case/spreadsheet';
import { lesson5Rows } from '../../course/checks';
import { exportMarkdown, handoffDraft } from '../../course/exportMd';
import { capabilities, orderTotal, outstandingUnits, retryPost, sendDigest, stuckOrders, viewOrders } from '../../engine/engine';
import { age, fmtDateTime, fmtTime, money } from '../../engine/format';
import { ROLE_LABEL, triggerLabel, type Operation } from '../../engine/operations';
import type { AiAction, View } from '../../engine/types';
import { Empty, Icon, Pill, StatusBadge } from '../common';
import { useLesson } from '../lesson/LessonContext';
import { Checks } from './Activity';

// ------------------------------------------------------------------ Slack

export function Slack() {
  const { run, act, store } = useLesson();
  const posts = run?.slack ?? [];
  const channels = [...new Set(posts.map((p) => p.channel))].sort();
  const [ch, setCh] = useState<string | undefined>();
  const active = ch && channels.includes(ch) ? ch : channels[0];
  if (!run) return <Empty>Run incoming orders to see what gets posted to Slack.</Empty>;
  if (!posts.length) return <Empty>Nothing has been posted to Slack. Your design has {useLesson().design.notifications.length} Slack rule(s).</Empty>;
  return (
    <div className="slack">
      <nav className="slack-channels" aria-label="Channels">
        <div className="slack-ws">Fernhill</div>
        {channels.map((c) => {
          const failed = posts.some((p) => p.channel === c && p.status === 'failed');
          return (
            <button key={c} className={c === active ? 'on' : ''} aria-current={c === active} onClick={() => setCh(c)}>
              {c} {failed && <span className="slack-fail-dot" aria-label="has a failed post">!</span>}
            </button>
          );
        })}
      </nav>
      <div className="slack-feed" aria-label={`${active} messages`}>
        {posts
          .filter((p) => p.channel === active)
          .map((p) => (
            <div key={p.id} className={`slack-msg ${p.status}`}>
              <div className="slack-avatar" aria-hidden>
                OT
              </div>
              <div>
                <div className="slack-meta">
                  <strong>Order Tracker</strong> <span className="muted small">APP · {fmtTime(p.at)}</span>
                  {p.status === 'failed' && (
                    <Pill tone="bad" icon="x">
                      Not delivered
                    </Pill>
                  )}
                  {p.attempts > 1 && p.status === 'sent' && <Pill tone="muted">Delivered on attempt {p.attempts}</Pill>}
                </div>
                <div className="slack-title">{p.title}</div>
                {p.lines.map((l, i) => (
                  <div key={i} className="slack-line">
                    {l}
                  </div>
                ))}
                {p.lines.length === 0 && <div className="slack-line muted">(no details)</div>}
                {p.status === 'failed' && (
                  <div className="slack-error">
                    {p.error}{' '}
                    <button
                      className="btn small"
                      onClick={() => {
                        act((r, _d, role) => retryPost(r, p.id, role));
                        store.update((s) => ({ ...s, l6: { ...s.l6, retried: true } }));
                      }}
                    >
                      <Icon name="retry" size={12} /> Retry
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ views

const FILTER_LABEL: Record<View['filter'], string> = {
  all: 'All orders',
  active: 'Active orders',
  needs_attention: 'Waiting on a person, on hold, or not sent to the warehouse',
  needs_review: 'Waiting for review',
  on_hold: 'On hold',
  shipped: 'Shipped',
};

export function Views() {
  const { run, design, role, scenario, store, act, selectOrder, setTab } = useLesson();
  const visible = design.views.filter((v) => v.audience === 'everyone' || v.audience === role);
  const [sel, setSel] = useState<string>();
  const view = visible.find((v) => v.id === sel) ?? visible[0];
  const digest = design.notifications.find((n) => n.trigger === 'daily_digest');
  const [err, setErr] = useState<string>();

  useEffect(() => {
    if (view && role === 'manager' && run) store.update((s) => (s.l4.managerOpened === view.id ? s : { ...s, l4: { ...s.l4, managerOpened: view.id } }));
  }, [view, role, run, store]);

  if (!run || !scenario) return <Empty>Run incoming orders first.</Empty>;
  const caps = capabilities(design);
  const rows = view ? viewOrders(run, view, scenario.now) : [];
  const stuck = new Map(stuckOrders(run, scenario.now).map((s) => [s.order.id, s]));

  return (
    <div className="views">
      <div className="row between wrap">
        <div className="subtabs" role="tablist" aria-label="Saved views">
          {visible.map((v) => (
            <button key={v.id} role="tab" aria-selected={view?.id === v.id} className={view?.id === v.id ? 'on' : ''} onClick={() => setSel(v.id)}>
              {v.name}
            </button>
          ))}
        </div>
        {digest && role === 'manager' && (
          <button
            className="btn small"
            onClick={() => {
              setErr(act((r, d, ro) => sendDigest(r, d, ro)));
              store.update((s) => ({ ...s, l4: { ...s.l4, managerOpened: 'digest' } }));
              setTab('slack');
            }}
          >
            <Icon name="slack" size={14} /> Send “what’s stuck” digest to {digest.channel}
          </button>
        )}
      </div>
      {err && <p className="error small">{err}</p>}
      {visible.length === 0 ? (
        <Empty>
          {design.views.length
            ? `No saved views are shared with the ${role === 'manager' ? 'manager' : 'order desk'}.`
            : 'No saved views yet. Ask the builder for one.'}
          {role === 'manager' && ' Rosa would have to ask someone what’s stuck.'}
        </Empty>
      ) : (
        view && (
          <>
            <p className="small muted">
              {FILTER_LABEL[view.filter]} · {view.sort.replace('_', ' ')} · for {view.audience === 'everyone' ? 'everyone' : view.audience === 'manager' ? 'the manager' : 'the order desk'}
            </p>
            <div className="table-wrap">
              <table className="grid">
                <thead>
                  <tr>
                    <th scope="col">Customer</th>
                    <th scope="col">PO</th>
                    <th scope="col">Status</th>
                    <th scope="col">Why</th>
                    <th scope="col">Waiting</th>
                    <th scope="col" className="num">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((o) => {
                    const s = stuck.get(o.id);
                    return (
                      <tr key={o.id} className="clickable" tabIndex={0} onClick={() => { selectOrder(o.id); setTab('orders'); }} onKeyDown={(e) => e.key === 'Enter' && (selectOrder(o.id), setTab('orders'))}>
                        <td>{caps.customersLinked ? customerById(o.customerId).name : o.customerAsWritten}</td>
                        <td className="mono">{o.poNumber}</td>
                        <td>
                          <StatusBadge status={o.status} />
                        </td>
                        <td className="small">{s?.reason ?? ''}</td>
                        <td className="nowrap small">{s ? age(s.since, scenario.now) : ''}</td>
                        <td className="num">{money(orderTotal(o))}</td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="muted">
                        Nothing here right now.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )
      )}
    </div>
  );
}

// ------------------------------------------------------------------ rules

const AI_LABEL: Record<AiAction, { title: string; desc: string }> = {
  create_orders: { title: 'Create orders from clean POs', desc: 'Typed PDFs where every value was read clearly.' },
  use_uncertain_values: { title: 'Use values it isn’t sure it read', desc: 'Smudged faxes, handwriting, cut-off scans.' },
  match_unknown_sku: { title: 'Match unknown product codes', desc: 'Pick the closest catalog item by spelling.' },
  promise_delivery: { title: 'Answer delivery-date requests', desc: 'Reply to the customer with a date.' },
};

export function AiPermissions({ compact }: { compact?: boolean }) {
  const { design, applyOps } = useLesson();
  const [err, setErr] = useState<string>();
  const change = (ops: Operation[], label: string) => {
    const r = applyOps(ops, { request: label, source: 'direct' });
    setErr(r.ok ? undefined : r.error);
  };
  return (
    <div className={`ai-perms ${compact ? 'compact' : ''}`}>
      <table className="grid compact">
        <caption className="sr-only">What AI may do</caption>
        <thead>
          <tr>
            <th scope="col">AI may…</th>
            <th scope="col">On its own</th>
            <th scope="col">Ask a person</th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(AI_LABEL) as AiAction[]).map((a) => (
            <tr key={a}>
              <th scope="row">
                <div>{AI_LABEL[a].title}</div>
                <div className="muted small">{AI_LABEL[a].desc}</div>
              </th>
              {(['auto', 'review'] as const).map((m) => (
                <td key={m}>
                  <label className="radio">
                    <input
                      type="radio"
                      name={`ai-${a}`}
                      aria-label={`${AI_LABEL[a].title}: ${m === 'auto' ? 'on its own' : 'ask a person'}`}
                      checked={design.ai[a] === m}
                      onChange={() => change([{ op: 'set_ai_permission', action: a, mode: m }], `${AI_LABEL[a].title}: ${m === 'auto' ? 'on its own' : 'ask a person'}`)}
                    />
                    <span>{m === 'auto' ? 'On its own' : 'Ask a person'}</span>
                  </label>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <fieldset className="checks-box">
        <legend>Business checks (send to review if they fail)</legend>
        {(
          [
            ['price_matches_catalog', 'Price matches the catalog'],
            ['quantity_usual', 'Quantity is within 2.5× the customer’s usual order'],
          ] as const
        ).map(([c, label]) => (
          <label key={c} className="checkbox">
            <input
              type="checkbox"
              checked={design.rules.checks.includes(c)}
              onChange={(e) => change([{ op: 'set_check', check: c, enabled: e.target.checked }], `${label}: ${e.target.checked ? 'on' : 'off'}`)}
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      {err && <p className="error small">{err}</p>}
    </div>
  );
}

export function Rules() {
  const { design, applyOps } = useLesson();
  const [err, setErr] = useState<string>();
  const change = (ops: Operation[], label: string) => {
    const r = applyOps(ops, { request: label, source: 'direct' });
    setErr(r.ok ? undefined : r.error);
  };
  const r = design.rules;
  return (
    <div className="rules">
      <p className="small muted">You can change rules here directly or by describing the change to the builder. Both make the same change, and both can be undone.</p>
      {err && <p className="error small">{err}</p>}
      <section>
        <h3>Recognizing orders</h3>
        <label className="field">
          <span>What makes two emails the same order</span>
          <select
            className="input"
            value={r.identity.join('+')}
            onChange={(e) => change([{ op: 'set_identity', parts: e.target.value.split('+') as never }], `Identify orders by ${e.target.selectedOptions[0].text}`)}
          >
            <option value="po_number">PO number</option>
            <option value="customer+po_number">Customer + PO number</option>
            <option value="po_number+sender">PO number + who sent the email</option>
            {!['po_number', 'customer+po_number', 'po_number+sender'].includes(r.identity.join('+')) && <option value={r.identity.join('+')}>{r.identity.join(' + ')}</option>}
          </select>
        </label>
        <label className="field">
          <span>An exact copy of an order you already have</span>
          <select className="input" value={r.duplicates} onChange={(e) => change([{ op: 'set_duplicate_policy', policy: e.target.value as never }], `Copies: ${e.target.selectedOptions[0].text}`)}>
            <option value="create_new">Create another order</option>
            <option value="ignore">Attach it to the existing order</option>
            <option value="review">Ask a person</option>
          </select>
        </label>
        <label className="field">
          <span>A known order arriving with different quantities or prices</span>
          <select className="input" value={r.changes} onChange={(e) => change([{ op: 'set_change_policy', policy: e.target.value as never }], `Changes: ${e.target.selectedOptions[0].text}`)}>
            <option value="create_new">Create another order</option>
            <option value="discard">Skip it</option>
            <option value="apply">Update the order automatically</option>
            <option value="review">Ask a person</option>
          </select>
        </label>
        <label className="field">
          <span>Emails forwarded by Fernhill staff</span>
          <select className="input" value={r.forwards} onChange={(e) => change([{ op: 'set_forward_policy', policy: e.target.value as never }], `Forwards: ${e.target.selectedOptions[0].text}`)}>
            <option value="process">Process like any other email</option>
            <option value="ignore">Skip them</option>
          </select>
        </label>
      </section>
      <section>
        <h3>What AI may do</h3>
        <AiPermissions compact />
      </section>
      <section>
        <h3>Slack</h3>
        {design.notifications.length === 0 && <p className="muted small">No Slack rules.</p>}
        <ul className="plain">
          {design.notifications.map((n) => (
            <li key={n.id} className="rule-row">
              <Icon name="slack" size={14} /> <strong>{n.channel}</strong> · {triggerLabel(n.trigger)}
              {n.mention ? ` · mentions ${n.mention}` : ''}
              <div className="small muted">Includes: {n.includes.map((i) => i.replace('_', ' ')).join(', ')}</div>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>Screens</h3>
        <p className="small">
          Review queue: {design.reviewQueue.sort.replace('_', ' ')} · Original PDF: {design.recordLayout.sourceDocument === 'beside' ? 'beside each order' : 'linked'} · Saved views:{' '}
          {design.views.map((v) => v.name).join(', ') || 'none'}
        </p>
        <p className="small">
          Order desk can: {design.permissions.operator.map((c) => c.replace(/_/g, ' ')).join(', ')}. Manager can: {design.permissions.manager.map((c) => c.replace(/_/g, ' ')).join(', ')}.
        </p>
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ data model

export function ModelView() {
  const { design } = useLesson();
  const caps = capabilities(design);
  const byId = (id?: string) => design.model.tables.find((t) => t.id === id);
  return (
    <div className="model">
      <div className="model-facts">
        <Fact ok={caps.lineItems} label="Holds several products per order" no={caps.lineItemsTableUnlinked ? 'Line items table isn’t linked to Orders with a product and quantity' : 'One product per order'} />
        <Fact ok={caps.customersLinked} label="Customers matched by account" no={caps.customersTableUnlinked ? 'Customers table exists but orders don’t link to it' : 'Customer stored as typed on the PO'} />
        <Fact
          ok={design.rules.identity.includes('customer') && !design.rules.identity.includes('sender')}
          label={`An order is identified by ${design.rules.identity.map((p) => (p === 'po_number' ? 'PO number' : p)).join(' + ')}`}
          no=""
        />
      </div>
      <div className="model-tables">
        {design.model.tables.map((t) => (
          <section key={t.id} className="model-table" aria-label={`${t.name} table`}>
            <h3>
              {t.name} <span className="muted small">· {ROLE_LABEL[t.role]}</span>
            </h3>
            <ul className="plain">
              {t.fields.map((f) => (
                <li key={f.id} className="model-field">
                  <span>{f.name}</span>
                  <span className="muted small">
                    {f.type === 'link' ? (
                      <>
                        <Icon name="arrow" size={11} /> {byId(f.linkTo)?.name}
                      </>
                    ) : (
                      f.type
                    )}
                    {!f.binding && ' · filled in by people'}
                  </span>
                </li>
              ))}
              {t.fields.length === 0 && <li className="muted small">No fields yet.</li>}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function Fact({ ok, label, no }: { ok: boolean; label: string; no: string }) {
  return (
    <div className={`fact ${ok ? 'ok' : 'warn'}`}>
      <Icon name={ok ? 'check' : 'alert'} size={14} />
      <span>
        <span className="sr-only">{ok ? 'Yes: ' : 'Not yet: '}</span>
        {ok ? label : no || label}
      </span>
    </div>
  );
}

// ------------------------------------------------------------------ ask your data

export function AskData() {
  const { run, design, stale, store } = useLesson();
  const [sku, setSku] = useState('FS-22');
  const [asked, setAsked] = useState<string | undefined>(store.state.l2Asked.includes('FS-22') ? 'FS-22' : undefined);
  if (!run) return <Empty>Run incoming orders first, so there’s data to ask about.</Empty>;
  const ans = asked ? outstandingUnits(run, design, asked) : undefined;
  const caps = capabilities(design);
  return (
    <div className="ask">
      <form
        className="ask-form"
        onSubmit={(e) => {
          e.preventDefault();
          setAsked(sku);
          store.update((s) => (s.l2Asked.includes(sku) ? s : { ...s, l2Asked: [...s.l2Asked, sku] }));
        }}
      >
        <label htmlFor="ask-sku">How many units of</label>
        <select id="ask-sku" className="input" value={sku} onChange={(e) => setSku(e.target.value)}>
          {catalog.map((c) => (
            <option key={c.sku} value={c.sku}>
              {c.sku} · {c.name}
            </option>
          ))}
        </select>
        <span>are ordered but not shipped yet?</span>
        <button className="btn primary" type="submit">
          Ask
        </button>
      </form>
      {stale && <p className="callout warn small">This answer uses the last run. You’ve changed the model since, so run incoming orders again.</p>}
      {ans && (
        <div className="answer">
          {ans.answer === null ? (
            <p className="big">Your model can’t answer this. {ans.problem}</p>
          ) : (
            <p className="big">
              <strong>{ans.answer}</strong> {asked} outstanding
              {asked === 'FS-22' && (
                <span className={`badge ${ans.answer === 22 ? 'ok' : 'bad'}`}>
                  <Icon name={ans.answer === 22 ? 'check' : 'x'} size={12} /> Rosa’s paper count: 22
                </span>
              )}
            </p>
          )}
          {ans.rows.length > 0 && (
            <table className="grid compact">
              <caption className="small muted">What your model counted</caption>
              <thead>
                <tr>
                  <th scope="col">Customer</th>
                  <th scope="col">PO</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="num">
                    Units
                  </th>
                </tr>
              </thead>
              <tbody>
                {ans.rows.map(({ order, qty }) => (
                  <tr key={order.id}>
                    <td>{caps.customersLinked ? customerById(order.customerId).name : order.customerAsWritten}</td>
                    <td className="mono">{order.poNumber}</td>
                    <td>
                      <StatusBadge status={order.status} />
                    </td>
                    <td className="num">{qty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!caps.lineItems && run.orders.some((o) => o.droppedLines.some((l) => l.sku === asked)) && (
            <p className="callout warn small">
              <Icon name="alert" /> Some POs list {asked} on a second or third line. Your model only kept the first product on each order, so those units aren’t counted.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ spreadsheet

export function Sheet() {
  const { discover, markOpened } = useLesson();
  useEffect(() => {
    markOpened('sheet');
    discover('e_sheet_dupes');
  }, [discover, markOpened]);
  return (
    <div className="sheet">
      <div className="pane-title">
        <Icon name="table" /> {rosaSheet.title}
      </div>
      <div className="table-wrap">
        <table className="grid sheet-grid">
          <thead>
            <tr>
              <th scope="col" className="rownum">
                #
              </th>
              {rosaSheet.columns.map((c) => (
                <th key={c} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rosaSheet.rows.map((r, i) => (
              <tr key={i} className={r.struck ? 'struck' : ''}>
                <td className="rownum">{i + 2}</td>
                <td>{r.date}</td>
                <td>{r.customer}</td>
                <td>{r.po}</td>
                <td className="mono">{r.item}</td>
                <td className="num">{r.qty}</td>
                <td className="num">{r.price}</td>
                <td className={r.notes ? 'note-cell' : ''}>
                  {r.notes}
                  {r.struck && <span className="sr-only"> (row struck through)</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">Struck-through rows are ones Rosa crossed out after catching a repeat.</p>
    </div>
  );
}

// ------------------------------------------------------------------ AI decisions (lesson 5)

export function AiResults() {
  const { run, stale, scenario } = useLesson();
  const rows = useMemo(() => (run ? lesson5Rows(run) : []), [run]);
  return (
    <div className="ai-results">
      <section>
        <h3>What AI may do</h3>
        <AiPermissions />
      </section>
      {!run ? (
        <Empty>Set the permissions, then press “Run incoming orders” to replay the same five purchase orders.</Empty>
      ) : (
        <section>
          {stale && <p className="callout warn small">You changed permissions since this run. Run incoming orders again to replay the same five POs.</p>}
          <h3>
            Run {run.runNumber}: what AI read and what it did
          </h3>
          {run.results
            .filter((r) => r.ai.length)
            .map((r) => {
              const ev = scenario?.events.find((e) => e.id === r.eventId);
              const email = ev?.type === 'email' ? emailById(ev.messageId) : undefined;
              const order = run.orders.find((o) => o.id === r.orderId);
              const row = rows.find((x) => x.po === order?.poNumber);
              return (
                <article key={r.eventId} className="ai-card">
                  <header>
                    <div>
                      <strong>{r.label}</strong>
                      <div className="small muted">
                        {email?.from.name} · {email && fmtDateTime(email.date)} · PO {order?.poNumber}
                      </div>
                    </div>
                    {row && (
                      <Pill tone={row.pass ? 'ok' : 'bad'} icon={row.pass ? 'check' : 'x'}>
                        {row.pass ? 'Right for the business' : 'Wrong for the business'}
                      </Pill>
                    )}
                  </header>
                  <div className="table-wrap">
                    <table className="grid compact">
                      <thead>
                        <tr>
                          <th scope="col">Read</th>
                          <th scope="col">Value</th>
                          <th scope="col">Source</th>
                          <th scope="col">Confidence</th>
                          <th scope="col">Action</th>
                          <th scope="col">Why</th>
                        </tr>
                      </thead>
                      <tbody>
                        {r.ai.map((d, i) => (
                          <tr key={i}>
                            <td>{d.field}</td>
                            <td className="mono">{d.value}</td>
                            <td className="small">{d.source}</td>
                            <td>
                              <Pill tone={d.confidence === 'high' ? 'muted' : 'warn'}>{d.confidence}</Pill>
                            </td>
                            <td>
                              <Pill tone={d.action === 'used' || d.action === 'matched' || d.action === 'replied' ? (d.correct ? 'ok' : 'bad') : 'warn'} icon={d.action === 'used' || d.action === 'matched' || d.action === 'replied' ? (d.correct ? 'check' : 'x') : 'user'}>
                                {
                                  {
                                    used: 'Used it',
                                    sent_to_review: 'Asked a person',
                                    matched: 'Matched it',
                                    replied: 'Replied to customer',
                                    drafted: 'Drafted a reply',
                                    flagged_by_check: 'Caught by check',
                                  }[d.action]
                                }
                              </Pill>
                            </td>
                            <td className="small">{d.why}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {row && <p className={`small ${row.pass ? '' : 'error'}`}>{row.detail}</p>}
                  {order && (
                    <p className="small muted">
                      Order: <StatusBadge status={order.status} /> {order.lines.map((l) => `${l.qty} × ${l.sku} @ ${money(l.unitPrice)}`).join(', ')} = {money(orderTotal(order))}
                    </p>
                  )}
                </article>
              );
            })}
        </section>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ handoff (lesson 6)

export function Handoff() {
  const { state, store, evaluation } = useLesson();
  const h = state.handoff;
  const set = (k: keyof typeof h, v: string) => store.update((s) => ({ ...s, handoff: { ...s.handoff, [k]: v.slice(0, 1500) } }));
  const fields: { k: keyof typeof h; label: string; hint: string }[] = [
    { k: 'automatic', label: 'What runs on its own', hint: 'Which emails become orders without anyone touching them?' },
    { k: 'people', label: 'What needs a person, and who', hint: 'What lands in the review queue? Who decides prices and delivery dates?' },
    { k: 'whereToLook', label: 'Where to look when something breaks', hint: 'Where do failures show up? What’s safe to retry?' },
    { k: 'next', label: 'What I’d change next', hint: 'One or two things, and why.' },
  ];
  const download = () => {
    const md = exportMarkdown(store.state);
    const blob = new Blob([md], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'fernhill-order-workflow.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <div className="handoff">
      <div className="row between wrap">
        <h3>Handoff for the next operator</h3>
        <button className="btn small" onClick={() => store.update((s) => ({ ...s, handoff: { ...handoffDraft(s.design), ...Object.fromEntries(Object.entries(s.handoff).filter(([, v]) => v.trim())) } }))}>
          <Icon name="sparkle" size={14} /> Fill empty answers from my workspace
        </button>
      </div>
      <p className="small muted">The draft comes straight from your design, with no AI involved. Edit it so it reads like you.</p>
      {fields.map((f) => (
        <label key={f.k} className="field">
          <span>{f.label}</span>
          <textarea className="input" rows={3} value={h[f.k]} placeholder={f.hint} onChange={(e) => set(f.k, e.target.value)} />
        </label>
      ))}
      <div className="row gap wrap">
        <button className="btn primary" onClick={download}>
          <Icon name="download" size={14} /> Export my workflow as Markdown
        </button>
        <span className="small muted">Includes your brief, data model, rules, test results, and this handoff.</span>
      </div>
      <Checks checks={evaluation.checks.filter((c) => c.id === 'handoff')} compact />
    </div>
  );
}
