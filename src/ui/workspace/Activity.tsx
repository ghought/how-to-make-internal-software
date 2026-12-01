import { compareRuns, reprocessEvent, retryPost } from '../../engine/engine';
import { fmtDateTime, fmtTime, money } from '../../engine/format';
import type { CheckResult } from '../../engine/types';
import { Empty, Icon, Pill } from '../common';
import { useLesson } from '../lesson/LessonContext';
import { OutcomeTag } from './Inbox';

export function Checks({ checks, compact }: { checks: CheckResult[]; compact?: boolean }) {
  return (
    <ul className={`checks ${compact ? 'compact' : ''}`}>
      {checks.map((c) => (
        <li key={c.id} className={c.pass ? 'pass' : 'fail'}>
          <span className="check-icon" aria-hidden>
            <Icon name={c.pass ? 'check' : 'dot'} size={14} />
          </span>
          <div>
            <div className="check-label">
              <span className="sr-only">{c.pass ? 'Passing: ' : 'Not yet: '}</span>
              {c.label}
            </div>
            <div className="check-detail">{c.detail}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function RunDiffView() {
  const { state, config } = useLesson();
  const history = config.scenario ? state.runs[config.scenario]?.history ?? [] : [];
  if (history.length < 2) return null;
  const prev = history[history.length - 2];
  const next = history[history.length - 1];
  const diff = compareRuns(prev, next);
  return (
    <section className="diff" aria-label="What changed since the last run">
      <h3>What changed since run {prev.runNumber}</h3>
      <p className="diff-headline">{diff.headline}</p>
      {next.designNote && next.designNote !== 'Same design as the previous run' && (
        <p className="small muted">
          <strong>Design changes:</strong> {next.designNote}
        </p>
      )}
      {diff.changes.length === 0 ? (
        <p className="small">Every email was handled the same way as last time.</p>
      ) : (
        <ul className="plain diff-list">
          {diff.changes.map((c) => (
            <li key={c.label}>
              <div className="strong">{c.label}</div>
              <div className="before">
                <span className="tag">Before</span> {c.before}
              </div>
              <div className="after">
                <span className="tag">Now</span> {c.after}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RunHeadline() {
  const { run, n, state, config } = useLesson();
  if (!run) return null;
  const history = config.scenario ? state.runs[config.scenario]?.history ?? [] : [];
  if (history.length > 1) return null; // the diff takes over from run 2
  const emails = run.results.filter((r) => r.outcome !== 'marked_shipped' && r.outcome !== 'flagged').length;
  const active = run.orders.filter((o) => o.status === 'active');
  const total = active.reduce((s, o) => s + o.lines.reduce((a, l) => a + l.qty * l.unitPrice, 0), 0);
  return (
    <section className="diff" aria-label="Run summary">
      <h3>Run {run.runNumber}</h3>
      <p className="diff-headline">
        {n === 3
          ? `Juniper sent one purchase order. The tracker now has ${active.length} active orders totaling ${money(total)}.`
          : `${emails} incoming events processed. ${active.length} active order${active.length === 1 ? '' : 's'}, ${money(total)}.`}
      </p>
      {n === 3 && active.length > 1 && (
        <p className="small">Read what happened to each email below, then change the workflow in Build and run the exact same emails again.</p>
      )}
    </section>
  );
}

export function Activity() {
  const { run, stale, act, design, evaluation, state, config, n, update } = { ...useLesson(), update: useLesson().store.update };
  if (!run) return <Empty>Nothing has run yet. Press “Run incoming orders” to process the inbox with your current design.</Empty>;
  const failed = run.slack.filter((p) => p.status === 'failed');
  const history = config.scenario ? state.runs[config.scenario]?.history ?? [] : [];

  const markRetried = () => update((s) => ({ ...s, l6: { ...s.l6, retried: true } }));

  return (
    <div className="activity">
      {stale && (
        <p className="callout warn">
          <Icon name="alert" /> You’ve changed the design since this run. Run incoming orders again to replay the same emails with your changes.
        </p>
      )}
      <RunHeadline />
      <RunDiffView />

      {failed.length > 0 && (
        <section className="failures" aria-label="Failures">
          <h3>
            <Icon name="alert" /> Needs fixing
          </h3>
          {failed.map((p) => (
            <div key={p.id} className="failure">
              <p>
                <strong>Slack post to {p.channel} failed</strong> at {fmtTime(p.at)}: {p.title}. {p.error}
              </p>
              <p className="small muted">{p.lines.join(' · ')}</p>
              <div className="row gap">
                <button
                  className="btn primary small"
                  onClick={() => {
                    act((r, _d, role) => retryPost(r, p.id, role));
                    markRetried();
                  }}
                >
                  <Icon name="retry" size={14} /> Retry the Slack post
                </button>
                {p.eventId && (
                  <button
                    className="btn small"
                    onClick={() => {
                      act((r, d, role) => reprocessEvent(r, d, p.eventId!, role));
                      markRetried();
                    }}
                  >
                    <Icon name="mail" size={14} /> Reprocess the email
                  </button>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      <section aria-label="What happened to each event">
        <h3>
          Run {run.runNumber}: what happened to each email <span className="muted small">· same events every run</span>
        </h3>
        <ol className="events">
          {run.results.map((r, i) => (
            <li key={`${r.eventId}-${i}`} className="event">
              <div className="event-top">
                <span className="time">{fmtTime(r.at)}</span>
                <span className="strong">{r.label}</span>
                <OutcomeTag outcome={r.outcome} />
              </div>
              <p>{r.text}</p>
              {r.warnings.map((w, j) => (
                <p key={j} className="warning small">
                  <Icon name="alert" size={12} /> {w}
                </p>
              ))}
            </li>
          ))}
        </ol>
      </section>

      <section aria-label="Tests">
        <h3>Tests</h3>
        <Checks checks={evaluation.checks} />
      </section>

      {run.outbound.length > 0 && (
        <section aria-label="Emails sent">
          <h3>Emails sent to customers</h3>
          {run.outbound.map((m) => (
            <div key={m.id} className={`outbound ${m.sentBy}`}>
              <div className="small">
                <Pill tone={m.sentBy === 'ai' ? 'warn' : 'muted'} icon={m.sentBy === 'ai' ? 'sparkle' : 'user'}>
                  {m.sentBy === 'ai' ? 'Sent by AI' : 'Sent by a person'}
                </Pill>{' '}
                to {m.to} · {fmtDateTime(m.at)}
              </div>
              <p className="pre">{m.body}</p>
            </div>
          ))}
        </section>
      )}

      {run.actions.length > 0 && (
        <section aria-label="What people did">
          <h3>What people did</h3>
          <ul className="plain small">
            {run.actions.map((a, i) => (
              <li key={i}>
                <Pill tone="muted" icon="user">
                  {a.role === 'manager' ? 'Manager' : 'Order desk'}
                </Pill>{' '}
                {a.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      {history.length > 1 && (
        <section aria-label="Run history">
          <h3>Run history</h3>
          <div className="table-wrap">
            <table className="grid compact">
              <thead>
                <tr>
                  <th scope="col">Run</th>
                  <th scope="col" className="num">
                    Active orders
                  </th>
                  <th scope="col" className="num">
                    Active total
                  </th>
                  <th scope="col" className="num">
                    In review
                  </th>
                  <th scope="col">Design</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.runNumber}>
                    <td>{h.runNumber}</td>
                    <td className="num">{h.activeOrders}</td>
                    <td className="num">{money(h.activeTotal)}</td>
                    <td className="num">{h.openReviews}</td>
                    <td className="small">{h.designNote}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <p className="small muted">
        Design version {design.version}
        {n === 6 && state.l6.retried ? ' · retry attempted' : ''}
      </p>
    </div>
  );
}
