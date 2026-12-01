import { useEffect, useMemo, useState } from 'react';
import { emailById } from '../../../content/case/emails';
import { lesson1Inbox } from '../../../content/case/scenarios';
import { fmtDate, fmtDateTime, fmtTime, minutesOf } from '../../engine/format';
import type { Email } from '../../engine/types';
import { Empty, Icon, Pill } from '../common';
import { useLesson } from '../lesson/LessonContext';
import { AttachmentChip, DocumentBody } from './DocumentView';

function inboxIds(n: number, scenarioEvents?: { type: string; messageId?: string }[]): string[] {
  if (n === 1) return lesson1Inbox;
  return (scenarioEvents ?? []).filter((e) => e.type === 'email').map((e) => e.messageId!);
}

export function Inbox() {
  const { n, scenario, run, markOpened, discover, state, design } = useLesson();
  const emails = useMemo(
    () => inboxIds(n, scenario?.events as never).map(emailById).sort((a, b) => minutesOf(b.date) - minutesOf(a.date)),
    [n, scenario],
  );
  const [selected, setSelected] = useState<string | undefined>(emails[0]?.id);
  const email = selected ? emailById(selected) : undefined;
  const [showFwd, setShowFwd] = useState(false);

  useEffect(() => {
    if (selected) markOpened(selected);
    setShowFwd(false);
    if (selected && emailById(selected).attachments.includes('po-4471-r1')) discover('e_revision_same_po');
  }, [selected, markOpened, discover]);

  const resultFor = (id: string) => {
    const ev = scenario?.events.find((e) => e.type === 'email' && e.messageId === id);
    return ev && run?.results.find((r) => r.eventId === ev.id);
  };

  return (
    <div className="inbox">
      <div className="inbox-list" role="listbox" aria-label="Messages">
        <div className="pane-title">
          <Icon name="mail" /> orders@fernhill.example
          <span className="muted"> · {emails.length} messages</span>
        </div>
        {emails.map((e) => {
          const res = resultFor(e.id);
          const read = state.opened.includes(e.id);
          return (
            <button
              key={e.id}
              role="option"
              aria-selected={selected === e.id}
              className={`inbox-row ${selected === e.id ? 'selected' : ''} ${read ? 'read' : 'unread'}`}
              onClick={() => setSelected(e.id)}
            >
              <div className="inbox-row-top">
                <span className="from">
                  {!read && <span className="unread-dot" aria-label="Unread" />}
                  {e.from.name}
                </span>
                <span className="time">{e.date.slice(0, 10) === emails[0]?.date.slice(0, 10) ? fmtTime(e.date) : fmtDate(e.date).slice(4)}</span>
              </div>
              <div className="subject">{e.subject}</div>
              <div className="inbox-row-meta">
                {e.attachments.length > 0 && (
                  <span className="muted small">
                    <Icon name="clip" size={12} /> {e.attachments.length}
                  </span>
                )}
                {e.forwarded && <Pill tone="muted">Forwarded</Pill>}
                {res && <OutcomeTag outcome={res.outcome} />}
              </div>
            </button>
          );
        })}
        {emails.length === 0 && <Empty>No messages.</Empty>}
      </div>
      <div className="inbox-reader">
        {email ? (
          <EmailReader
            email={email}
            showFwd={showFwd}
            onToggleFwd={() => {
              setShowFwd((v) => !v);
              if (!showFwd && email.forwarded) discover('e_forward_header');
            }}
            beside={design.recordLayout.sourceDocument === 'beside'}
          />
        ) : (
          <Empty>Select a message.</Empty>
        )}
      </div>
    </div>
  );
}

export function OutcomeTag({ outcome }: { outcome: string }) {
  const map: Record<string, { tone: 'ok' | 'warn' | 'bad' | 'muted' | 'hold'; text: string }> = {
    created_order: { tone: 'ok', text: 'New order' },
    created_order_for_review: { tone: 'warn', text: 'Order · needs review' },
    created_duplicate_order: { tone: 'bad', text: 'Duplicate order' },
    attached_copy: { tone: 'muted', text: 'Copy attached' },
    queued_copy_for_review: { tone: 'warn', text: 'Copy? · review' },
    revision_created_new_order: { tone: 'bad', text: 'Revision → new order' },
    revision_discarded: { tone: 'bad', text: 'Change skipped' },
    revision_applied: { tone: 'ok', text: 'Order updated' },
    revision_queued: { tone: 'warn', text: 'Change · review' },
    ignored_forward: { tone: 'muted', text: 'Skipped forward' },
    marked_shipped: { tone: 'muted', text: 'Shipped' },
    flagged: { tone: 'warn', text: 'Flagged' },
    put_on_hold: { tone: 'hold', text: 'On hold' },
    not_an_order: { tone: 'muted', text: 'Not an order' },
    reprocessed: { tone: 'muted', text: 'Reprocessed' },
  };
  const m = map[outcome] ?? { tone: 'muted' as const, text: outcome };
  return (
    <Pill tone={m.tone} icon={m.tone === 'bad' ? 'alert' : m.tone === 'warn' ? 'flag' : undefined}>
      {m.text}
    </Pill>
  );
}

function EmailReader({ email, showFwd, onToggleFwd, beside }: { email: Email; showFwd: boolean; onToggleFwd: () => void; beside: boolean }) {
  return (
    <article className="email" aria-label={`Email: ${email.subject}`}>
      <h3 className="email-subject">{email.subject}</h3>
      <dl className="email-head">
        <dt>From</dt>
        <dd>
          {email.from.name} &lt;{email.from.email}&gt;
        </dd>
        <dt>To</dt>
        <dd>{email.to.join(', ')}</dd>
        {email.cc && (
          <>
            <dt>Cc</dt>
            <dd>{email.cc.join(', ')}</dd>
          </>
        )}
        <dt>Date</dt>
        <dd>{fmtDateTime(email.date)}</dd>
      </dl>
      <div className="email-body">{email.body}</div>
      {email.forwarded && (
        <div className="fwd">
          <button className="link-btn" aria-expanded={showFwd} onClick={onToggleFwd}>
            {showFwd ? '▾' : '▸'} ---------- Forwarded message ----------
          </button>
          {showFwd && (
            <dl className="email-head fwd-head">
              <dt>From</dt>
              <dd>
                {email.forwarded.from.name} &lt;{email.forwarded.from.email}&gt;
              </dd>
              <dt>To</dt>
              <dd>
                {email.forwarded.to.map((t) => (
                  <mark key={t} className={t.startsWith('orders@') ? 'hl' : ''}>
                    {t}
                  </mark>
                ))}
              </dd>
              {email.forwarded.cc && (
                <>
                  <dt>Cc</dt>
                  <dd>{email.forwarded.cc.join(', ')}</dd>
                </>
              )}
              <dt>Date</dt>
              <dd>{fmtDateTime(email.forwarded.date)}</dd>
              <dt>Subject</dt>
              <dd>{email.forwarded.subject}</dd>
            </dl>
          )}
          {showFwd && email.forwarded.to.some((t) => t.startsWith('orders@')) && (
            <p className="callout small">
              <Icon name="eye" /> The original already went to orders@. This forward is a second copy of the same PDF.
            </p>
          )}
        </div>
      )}
      {email.attachments.length > 0 && (
        <div className="email-attachments">
          <div className="po-label">Attachments</div>
          {email.attachments.map((a) => (
            <AttachmentChip key={a} id={a} />
          ))}
        </div>
      )}
      {beside && email.attachments[0] && (
        <div className="inline-doc">
          <DocumentBody id={email.attachments[0]} />
        </div>
      )}
      {!beside && email.attachments[0] && (
        <details className="inline-doc-toggle">
          <summary>Preview {email.attachments.length === 1 ? 'the attachment' : 'the first attachment'} here</summary>
          <DocumentBody id={email.attachments[0]} />
        </details>
      )}
    </article>
  );
}
