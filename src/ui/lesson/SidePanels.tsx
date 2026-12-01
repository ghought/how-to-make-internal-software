import { useEffect, useRef, useState } from 'react';
import { coworkerById, factNote } from '../../../content/case/coworkers';
import { askBuilder, askCoworker, askHint, ApiError, STATIC_SITE, useAiAvailable } from '../../api';
import { section } from '../../course/content';
import { reference } from '../../course/reference';
import { lessonConfigs, type Suggestion } from '../../../content/lessons/config';
import type { BuilderTurn } from '../../state/state';
import { Link } from '../../router';
import { Icon, Markdown, Pill, initials } from '../common';
import { Checks } from '../workspace/Activity';
import { useLesson } from './LessonContext';

// ------------------------------------------------------------------ lesson panel

const REFERENCE_BRIEF = {
  user: 'Rosa, the operations manager. She types every PO into her spreadsheet and decides what ships.',
  problem:
    'The same PO reaches orders@ more than once: Marcus forwards POs that already arrived, and revisions come in on the same thread. The tracker counts each email as a new order, so totals are wrong and Rosa still re-types everything.',
  change: 'Customers keep emailing PDFs. The tracker recognizes a copy of a PO it already has, and shows Rosa a revision instead of creating another order.',
  measure: 'Zero double-counted orders in a week of real email, and the Monday inbox done by 9:30.',
};

export function LessonPanel() {
  const L = useLesson();
  const { content, n, evaluation, state, store } = L;
  const ai = useAiAvailable();
  const [hint, setHint] = useState<{ text?: string; error?: string; loading?: boolean }>({});
  const [refMsg, setRefMsg] = useState<string>();
  const prog = state.lessons[n];
  const next = lessonConfigs.find((c) => c.n === n + 1);
  const sample = store.kind === 'sample';

  const adopt = () => {
    if (n === 1) {
      store.update((s) => ({ ...s, brief: { ...REFERENCE_BRIEF } }));
      setRefMsg('Filled in the reference brief. Edit it to make it yours.');
      return;
    }
    const ops = reference(n, state.design);
    if (!ops.length) {
      setRefMsg('Your design already matches the reference approach.');
      return;
    }
    const r = L.applyOps(ops, { request: 'Use Garrett’s approach for this lesson', source: 'reference' });
    if (r.ok) {
      store.update((s) => ({ ...s, lessons: { ...s.lessons, [n]: { ...(s.lessons[n] ?? { status: 'in_progress' }), adoptedReference: true } } }));
      setRefMsg(`Applied: ${r.descriptions.join(' ')}${L.config.scenario ? ' Run incoming orders to test it.' : ''} You can undo it in Build.`);
    } else setRefMsg(r.error);
  };

  return (
    <div className="lesson-panel">
      <p className="eyebrow">{sample ? 'Sample lesson' : `Lesson ${n} of 6`}</p>
      <h2 className="lesson-title">{content.title}</h2>
      <details className="intro-again">
        <summary>Garrett’s introduction</summary>
        <Markdown text={section(content, 'Intro')} className="prose" />
      </details>

      {evaluation.complete && (
        <div className="complete" role="status">
          <Icon name="check" /> <strong>Lesson complete.</strong>{' '}
          {sample ? (
            <>
              Your sample work stays separate from the course. <Link to="/lesson/1">Start the course from Lesson 1 →</Link>
            </>
          ) : next ? (
            <Link to={`/lesson/${next.n}`}>Next: Lesson {next.n} →</Link>
          ) : (
            <>
              You’ve finished the course. Export your workflow from the Handoff tab.
            </>
          )}
        </div>
      )}

      <section>
        <h3>Assignment</h3>
        <Markdown text={section(content, 'Assignment')} className="prose small-prose" />
      </section>

      {n === 3 && <Steps />}

      <section>
        <h3>Check</h3>
        <Checks checks={evaluation.checks} compact />
        {evaluation.notes.length > 0 && (
          <div className="notes">
            {evaluation.notes.map((t, i) => (
              <p key={i} className="note">
                {t}
              </p>
            ))}
          </div>
        )}
        {ai.ai && !evaluation.complete && (
          <div className="hint">
            <button
              className="btn small ghost"
              disabled={hint.loading}
              onClick={async () => {
                setHint({ loading: true });
                try {
                  const r = await askHint({ lesson: n, failing: evaluation.checks.filter((c) => !c.pass).map(({ label, detail }) => ({ label, detail })) });
                  setHint({ text: r.hint });
                } catch (e) {
                  setHint({ error: e instanceof ApiError ? e.message : 'The coach is unavailable right now.' });
                }
              }}
            >
              <Icon name="sparkle" size={14} /> {hint.loading ? 'Thinking…' : 'Ask the coach for a nudge'}
            </button>
            {hint.text && (
              <p className="coach">
                <Pill tone="accent" icon="sparkle">
                  Coach · live AI
                </Pill>{' '}
                {hint.text}
              </p>
            )}
            {hint.error && <p className="error small">{hint.error} The checks above still say what’s missing.</p>}
          </div>
        )}
      </section>

      {n === 1 ? <BriefEditor /> : <BriefSummary />}

      {section(content, 'Terms you’ll meet') && (
        <details className="terms">
          <summary>Terms you’ll meet</summary>
          <Markdown text={section(content, 'Terms you’ll meet')} className="prose small-prose" />
        </details>
      )}

      <section>
        <h3>Evidence</h3>
        <Markdown text={section(content, 'Evidence')} className="prose small-prose" />
      </section>

      <details className="reference" onToggle={() => undefined}>
        <summary>How I’d build it</summary>
        <p className="small muted">Try your own approach first. There’s more than one way to pass the checks.</p>
        <Markdown text={section(content, 'How I’d build it')} className="prose small-prose" />
        <h4>When I’d change it</h4>
        <Markdown text={section(content, 'When I’d change it')} className="prose small-prose" />
        <button className="btn small" onClick={adopt}>
          {n === 1 ? 'Use this brief as a starting point' : 'Use this approach in my workspace'}
        </button>
        {refMsg && <p className="small">{refMsg}</p>}
        {prog?.adoptedReference && <p className="small muted">You adopted the reference approach for this lesson.</p>}
      </details>
    </div>
  );
}

function Steps() {
  const L = useLesson();
  const { state, run, evaluation, config } = L;
  const opened = ['m-4471', 'm-4471-fwd', 'm-4471-rev'].filter((m) => state.opened.includes(m)).length;
  const runs = state.runs[config.scenario!]?.history.length ?? 0;
  const changed = state.history.some((h) => h.lesson === 3) || state.design.rules.duplicates !== 'create_new' || state.design.rules.changes !== 'create_new';
  const freshRun = !!run && !L.stale;
  const steps = [
    { label: 'Open the three emails and their PDFs in the inbox', done: opened >= 2 },
    { label: 'Press “Run incoming orders” and count the orders', done: runs >= 1 },
    { label: 'Read what happened to each email in the activity log', done: state.opened.includes('activity-l3') },
    { label: 'Change the workflow in Build (or adopt my approach)', done: changed },
    { label: 'Run the exact same emails again and compare', done: runs >= 2 && freshRun && changed },
    { label: 'If a change is waiting, approve it and watch the total', done: evaluation.complete },
  ];
  const current = steps.findIndex((s) => !s.done);
  return (
    <section>
      <h3>Steps</h3>
      <ol className="steps">
        {steps.map((s, i) => (
          <li key={i} className={s.done ? 'done' : i === current ? 'current' : ''}>
            <span className="step-num" aria-hidden>
              {s.done ? <Icon name="check" size={12} /> : i + 1}
            </span>
            <span>
              {s.label}
              {s.done && <span className="sr-only"> (done)</span>}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function BriefEditor() {
  const { state, store } = useLesson();
  const b = state.brief;
  const set = (k: keyof typeof b, v: string) => store.update((s) => ({ ...s, brief: { ...s.brief, [k]: v.slice(0, 600) } }));
  const fields: { k: keyof typeof b; label: string; ph: string }[] = [
    { k: 'user', label: 'Who you’re helping', ph: 'One person or role. Who feels this problem every week?' },
    { k: 'problem', label: 'The recurring problem', ph: 'What goes wrong, how often, and why. Use what you found.' },
    { k: 'change', label: 'The smallest useful change', ph: 'What could change on Fernhill’s side this month?' },
    { k: 'measure', label: 'How you’ll know it improved', ph: 'A number, a time, or a yes/no you could check next week.' },
  ];
  return (
    <section className="brief">
      <h3>Your brief</h3>
      {fields.map((f) => (
        <label key={f.k} className="field">
          <span>{f.label}</span>
          <textarea className="input" rows={2} value={b[f.k]} placeholder={f.ph} onChange={(e) => set(f.k, e.target.value)} />
        </label>
      ))}
      <p className="small muted">Saved as you type. Your brief follows you into every lesson.</p>
    </section>
  );
}

function BriefSummary() {
  const { state, store } = useLesson();
  const b = state.brief;
  if (store.kind === 'sample') return null;
  const empty = !b.user && !b.problem;
  return (
    <details className="brief-summary">
      <summary>Your brief (from Lesson 1)</summary>
      {empty ? (
        <p className="small muted">
          You haven’t written a brief yet. <Link to="/lesson/1">Write it in Lesson 1.</Link>
        </p>
      ) : (
        <dl className="kv small">
          <dt>User</dt>
          <dd>{b.user}</dd>
          <dt>Problem</dt>
          <dd>{b.problem}</dd>
          <dt>Smallest change</dt>
          <dd>{b.change}</dd>
          <dt>Measure</dt>
          <dd>{b.measure}</dd>
        </dl>
      )}
    </details>
  );
}

// ------------------------------------------------------------------ builder panel

function scoreMatch(text: string, s: Suggestion) {
  const words = (x: string) => new Set(x.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);
  const stop = new Set(['the', 'and', 'for', 'that', 'with', 'this', 'when', 'from', 'each', 'into', 'any', 'all', 'our', 'have', 'make', 'show']);
  const a = [...words(text)].filter((w) => !stop.has(w));
  const b = words(s.request);
  if (!a.length) return 0;
  return a.filter((w) => b.has(w) || [...b].some((x) => x.startsWith(w.slice(0, 5)))).length / a.length;
}

export function BuilderPanel() {
  const L = useLesson();
  const { config, state, n, design } = L;
  const ai = useAiAvailable();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [match, setMatch] = useState<{ s?: Suggestion; text: string }>();
  const listRef = useRef<HTMLDivElement>(null);
  const seen = useRef(-1); // only follow new replies, not the history shown on open
  const turns = state.builder.filter((t) => t.lesson === n);
  const lastChange = state.history[state.history.length - 1];

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    list.scrollTo({ top: list.scrollHeight });
    // The side panel scrolls too; bring the newest reply into view there as well.
    if (seen.current >= 0 && list.children.length > seen.current) (list.lastElementChild as HTMLElement | null)?.scrollIntoView({ block: 'nearest' });
    seen.current = list.children.length;
  }, [turns.length]);

  const applySuggestion = (s: Suggestion) => {
    const ops = s.ops(design);
    if (!ops.length) {
      L.addTurn({ request: s.request, source: 'guided', status: 'unsupported', message: 'Your workspace already does this. Nothing changed.' });
      return;
    }
    const r = L.applyOps(ops, { request: s.request, source: 'guided' });
    if (!r.ok) L.addTurn({ request: s.request, source: 'guided', status: 'error', message: r.error });
  };

  const submitAi = async (request: string) => {
    setBusy(true);
    const recent = turns.slice(-4).map((t) => ({
      request: t.request,
      outcome: t.status === 'applied' ? `Applied: ${(t.descriptions ?? []).join(' ')}` : t.status === 'undone' ? 'Applied, then undone' : t.message ?? t.status,
    }));
    try {
      const reply = await askBuilder({ lesson: n, request, design, recent });
      if (reply.kind === 'operations') {
        const r = L.applyOps(reply.operations, { request, source: 'ai' });
        if (!r.ok) L.addTurn({ request, source: 'ai', status: 'error', message: `The builder proposed a change this workspace couldn’t apply: ${r.error} Nothing changed.` });
      } else if (reply.kind === 'clarify') {
        L.addTurn({ request, source: 'ai', status: 'clarify', message: reply.question, options: reply.options.map((o) => ({ label: o, request: o })) });
      } else {
        L.addTurn({ request, source: 'ai', status: 'unsupported', message: reply.message });
      }
      setText('');
    } catch (e) {
      L.addTurn({
        request,
        source: 'ai',
        status: 'error',
        message: `${e instanceof ApiError ? e.message : 'The builder didn’t respond.'} Nothing in your workspace changed.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const submitGuided = (request: string) => {
    let best: Suggestion | undefined;
    let score = 0;
    for (const s of config.suggestions) {
      const sc = scoreMatch(request, s);
      if (sc > score) {
        score = sc;
        best = s;
      }
    }
    setMatch({ s: score >= 0.34 ? best : undefined, text: request });
  };

  if (!config.builder) {
    return (
      <div className="builder">
        <h2 className="panel-h">Build</h2>
        <p className="muted">There’s nothing to build in this lesson. Watching comes first. You’ll start changing the tracker in Lesson 2.</p>
      </div>
    );
  }

  return (
    <div className="builder">
      <div className="row between">
        <h2 className="panel-h">Build</h2>
        {ai.loaded && (
          <Pill tone={ai.ai ? 'accent' : 'muted'} icon={ai.ai ? 'sparkle' : 'book'}>
            {ai.ai ? 'Live AI' : 'Guided mode'}
          </Pill>
        )}
      </div>
      <p className="small muted">
        {ai.ai
          ? 'Describe a change in plain words. The builder turns it into changes this workspace supports, and you can inspect and undo each one.'
          : `${STATIC_SITE ? 'This preview has no AI server' : 'Live AI isn’t connected'}, so you’re in guided mode. Pick a suggested change below. Each one makes the same workspace changes the AI builder would.`}
      </p>

      <div className="turns" ref={listRef} aria-live="polite">
        {turns.map((t) => (
          <Turn key={t.id} t={t} onOption={(r) => (ai.ai ? submitAi(r) : submitGuided(r))} onRetry={() => submitAi(t.request)} canRetry={ai.ai && t.source === 'ai'} />
        ))}
        {busy && <div className="turn app muted">Working on it…</div>}
      </div>

      <div className="row between undo-row">
        <button className="btn small" disabled={!lastChange} onClick={() => L.undo()} title={lastChange ? `Undo: ${lastChange.descriptions.join(' ')}` : 'Nothing to undo'}>
          <Icon name="undo" size={14} /> Undo last change
        </button>
        {config.scenario && turns.some((t) => t.status === 'applied') && L.stale && (
          <button className="btn small primary" onClick={L.runNow}>
            <Icon name="play" size={12} /> Run incoming orders to test it
          </button>
        )}
      </div>

      <form
        className="builder-form"
        onSubmit={(e) => {
          e.preventDefault();
          const r = text.trim();
          if (r.length < 2 || busy) return;
          if (ai.ai) submitAi(r);
          else submitGuided(r);
        }}
      >
        <label htmlFor="builder-input" className="sr-only">
          Describe a change
        </label>
        <textarea
          id="builder-input"
          className="input"
          rows={3}
          maxLength={600}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={ai.ai ? 'e.g. “Put the original PDF beside each order”' : 'Type what you want, and guided mode will find the closest suggested change'}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) (e.currentTarget.form as HTMLFormElement).requestSubmit();
          }}
        />
        <button className="btn primary" type="submit" disabled={busy || text.trim().length < 2}>
          <Icon name="build" size={14} /> {ai.ai ? 'Build' : 'Find a matching change'}
        </button>
      </form>
      {match && !ai.ai && (
        <div className="match">
          {match.s ? (
            <>
              <p className="small">
                <Pill tone="muted" icon="book">
                  Guided match · not AI
                </Pill>{' '}
                Closest suggested change to “{match.text}”:
              </p>
              <p className="quote">{match.s.request}</p>
              <button
                className="btn small primary"
                onClick={() => {
                  applySuggestion(match.s!);
                  setMatch(undefined);
                  setText('');
                }}
              >
                Apply this change
              </button>{' '}
              <button className="btn small ghost" onClick={() => setMatch(undefined)}>
                Cancel
              </button>
            </>
          ) : (
            <p className="small">Guided mode couldn’t match that to a supported change. Pick one of the suggestions below, or connect live AI to describe changes freely.</p>
          )}
        </div>
      )}

      <section className="suggestions">
        <h3>Suggested changes</h3>
        <p className="small muted">Some are better ideas than others. Try them and run the inbox to see.</p>
        <ul className="plain">
          {config.suggestions.map((s) => (
            <li key={s.id}>
              <button className="suggestion" onClick={() => applySuggestion(s)}>
                <span>“{s.request}”</span>
                <span className="small accent">Apply</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Turn({ t, onOption, onRetry, canRetry }: { t: BuilderTurn; onOption: (r: string) => void; onRetry: () => void; canRetry: boolean }) {
  const src = { ai: 'Live AI', guided: 'Guided', reference: 'Reference approach', direct: 'Changed directly' }[t.source];
  return (
    <div className="turn-pair">
      <div className="turn you">
        <span className="sr-only">You: </span>
        {t.request}
      </div>
      <div className={`turn app ${t.status}`}>
        <div className="turn-meta small muted">
          {src}
          {t.version ? ` · version ${t.version}` : ''}
        </div>
        {t.status === 'applied' || t.status === 'undone' ? (
          <>
            <div className="strong small">{t.status === 'undone' ? 'Changed, then undone:' : 'Changed:'}</div>
            <ul className={`small ${t.status === 'undone' ? 'struck' : ''}`}>
              {(t.descriptions ?? []).map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          </>
        ) : t.status === 'clarify' ? (
          <>
            <p className="small">{t.message}</p>
            <div className="row gap wrap">
              {(t.options ?? []).map((o) => (
                <button key={o.label} className="btn small" onClick={() => onOption(o.request)}>
                  {o.label}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="small">{t.message}</p>
            {t.status === 'error' && canRetry && (
              <button className="btn small" onClick={onRetry}>
                <Icon name="retry" size={12} /> Try again
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ team panel

export function TeamPanel() {
  const L = useLesson();
  const { config, state, store, n, discover } = L;
  const ai = useAiAvailable();
  const [who, setWho] = useState(config.coworkers[0]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ msg: string; q: string }>();
  const c = coworkerById(who);
  const convo = state.interviews[who] ?? [];
  const listRef = useRef<HTMLDivElement>(null);
  const seen = useRef(-1); // only follow new replies, not the history shown on open
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    list.scrollTo({ top: list.scrollHeight });
    // The side panel scrolls too; bring the newest reply into view there as well.
    if (seen.current >= 0 && list.children.length > seen.current) (list.lastElementChild as HTMLElement | null)?.scrollIntoView({ block: 'nearest' });
    seen.current = list.children.length;
  }, [convo.length, who]);

  const push = (turns: { from: 'learner' | 'coworker'; text: string; mode?: 'live' | 'guided'; reveals?: string[] }[]) =>
    store.update((s) => ({ ...s, interviews: { ...s.interviews, [who]: [...(s.interviews[who] ?? []), ...turns].slice(-40) } }));

  const askGuided = (q: { q: string; a: string; reveals: string[] }) => {
    push([
      { from: 'learner', text: q.q },
      { from: 'coworker', text: q.a, mode: 'guided', reveals: q.reveals },
    ]);
    if (q.reveals.length) discover(...q.reveals);
  };

  const askLive = async (q: string) => {
    setBusy(true);
    setErr(undefined);
    try {
      const r = await askCoworker({ coworker: who, question: q, lesson: n, history: convo.slice(-10).map(({ from, text }) => ({ from, text })) });
      push([
        { from: 'learner', text: q },
        { from: 'coworker', text: r.answer, mode: 'live', reveals: r.reveals },
      ]);
      if (r.reveals.length) discover(...r.reveals);
      setText('');
    } catch (e) {
      setErr({ msg: e instanceof ApiError ? e.message : `${c.name.split(' ')[0]} didn’t answer.`, q });
    } finally {
      setBusy(false);
    }
  };

  const guided = c.guided.filter((g) => !g.lessons || g.lessons.includes(n));
  const askedSet = new Set(convo.filter((t) => t.from === 'learner').map((t) => t.text));
  const notes = state.discoveries;

  return (
    <div className="team">
      <div className="row between">
        <h2 className="panel-h">Ask the team</h2>
        {ai.loaded && (
          <Pill tone={ai.ai ? 'accent' : 'muted'} icon={ai.ai ? 'sparkle' : 'book'}>
            {ai.ai ? 'Live AI' : 'Guided mode'}
          </Pill>
        )}
      </div>
      <div className="coworker-tabs" role="tablist" aria-label="Coworkers">
        {config.coworkers.map((id) => {
          const p = coworkerById(id);
          return (
            <button key={id} role="tab" aria-selected={who === id} className={who === id ? 'on' : ''} onClick={() => setWho(id)}>
              <span className={`avatar av-${id}`} aria-hidden>
                {initials(p.name)}
              </span>
              <span>
                <span className="strong">{p.name.split(' ')[0]}</span>
                <span className="small muted block">{p.role.split('.')[0]}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="convo" ref={listRef} aria-live="polite">
        {convo.length === 0 && <p className="small muted">{c.name}: {c.role}</p>}
        {convo.map((t, i) => (
          <div key={i} className={`bubble ${t.from}`}>
            {t.from === 'coworker' && (
              <div className="small muted">
                {c.name.split(' ')[0]} · {t.mode === 'live' ? 'live AI' : 'scripted answer'}
              </div>
            )}
            <p>{t.text}</p>
            {t.reveals && t.reveals.length > 0 && (
              <p className="small learned">
                <Icon name="book" size={12} /> Added to your notes
              </p>
            )}
          </div>
        ))}
        {busy && <div className="bubble coworker muted">…</div>}
      </div>
      {err && (
        <div className="error small">
          {err.msg}{' '}
          <button className="btn small" onClick={() => askLive(err.q)}>
            <Icon name="retry" size={12} /> Try again
          </button>{' '}
          Or pick one of the questions below.
        </div>
      )}

      {ai.ai ? (
        <form
          className="builder-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim().length >= 2 && !busy) askLive(text.trim());
          }}
        >
          <label htmlFor="ask-input" className="sr-only">
            Ask {c.name}
          </label>
          <textarea id="ask-input" className="input" rows={2} maxLength={400} value={text} onChange={(e) => setText(e.target.value)} placeholder={`Ask ${c.name.split(' ')[0]} anything about the work`} />
          <button className="btn primary" type="submit" disabled={busy || text.trim().length < 2}>
            <Icon name="chat" size={14} /> Ask
          </button>
        </form>
      ) : (
        <p className="small muted">Guided mode: choose a question. With live AI you can ask anything.</p>
      )}

      <section>
        <h3 className="small-h">{ai.ai ? 'Or start with' : 'Questions'}</h3>
        <ul className="plain">
          {guided.map((g) => (
            <li key={g.q}>
              <button className={`suggestion ${askedSet.has(g.q) ? 'asked' : ''}`} onClick={() => askGuided(g)}>
                <span>{g.q}</span>
                {askedSet.has(g.q) && <span className="small muted">Asked</span>}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="notebook">
        <h3 className="small-h">
          <Icon name="book" size={14} /> Your notes
        </h3>
        {notes.length === 0 ? (
          <p className="small muted">What you learn from people and evidence collects here.</p>
        ) : (
          <ul className="small">
            {notes.map((id) => (
              <li key={id}>{factNote(id)}</li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
