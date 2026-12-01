import { useEffect, useState } from 'react';
import type { TabId } from '../../../content/lessons/config';
import { section } from '../../course/content';
import { Link } from '../../router';
import { Icon, Markdown, Pill } from '../common';
import { Activity } from '../workspace/Activity';
import { DocumentModal } from '../workspace/DocumentView';
import { Inbox } from '../workspace/Inbox';
import { Orders, Totals } from '../workspace/Orders';
import { AiResults, AskData, Handoff, ModelView, Rules, Sheet, Slack, Views } from '../workspace/Panels';
import { ReviewQueue } from '../workspace/ReviewQueue';
import { LessonProvider, useLesson, type PanelId } from './LessonContext';
import { BuilderPanel, LessonPanel, TeamPanel } from './SidePanels';
import { TopBar } from '../TopBar';

const TAB_LABEL: Record<TabId, string> = {
  inbox: 'Inbox',
  sheet: 'Rosa’s spreadsheet',
  orders: 'Orders',
  model: 'Data model',
  ask: 'Ask your data',
  review: 'Review queue',
  views: 'Saved views',
  slack: 'Slack',
  rules: 'Rules',
  ai: 'AI decisions',
  activity: 'Activity & tests',
  handoff: 'Handoff',
};

export function LessonPage({ n }: { n: number }) {
  return (
    <LessonProvider n={n}>
      <LessonScreen />
    </LessonProvider>
  );
}

function LessonScreen() {
  const L = useLesson();
  const { n, content, state, store } = L;
  const read = state.lessons[n]?.readIntro;

  useEffect(() => {
    store.update((s) => {
      const cur = s.lessons[n];
      const status = L.evaluation.complete ? 'complete' : cur?.status === 'complete' ? 'complete' : 'in_progress';
      if (cur?.status === status && s.lastLesson === n) return s;
      return {
        ...s,
        lastLesson: n,
        lessons: { ...s.lessons, [n]: { ...(cur ?? {}), status, completedAt: status === 'complete' ? cur?.completedAt ?? new Date().toISOString() : cur?.completedAt } },
      };
    });
  }, [n, L.evaluation.complete, store]);

  useEffect(() => {
    document.title = `${content.title} · How to Make Internal Software`;
  }, [content.title]);

  if (!read) return <Intro />;
  return (
    <div className="app-shell">
      <TopBar lesson={n} />
      <main className={`lesson-layout mobile-${L.panel === 'lesson' ? 'lesson' : L.panel}`} id="main">
        <Workspace />
        <aside className="side" aria-label="Lesson, builder, and team">
          <PanelTabs />
          <div className="side-body">
            {L.panel === 'lesson' && <LessonPanel />}
            {L.panel === 'build' && <BuilderPanel />}
            {L.panel === 'team' && <TeamPanel />}
          </div>
        </aside>
      </main>
      <MobileNav />
      <DocumentModal />
      <div className="sr-only" role="status" aria-live="polite">
        {L.message}
      </div>
    </div>
  );
}

function Intro() {
  const { n, content, store } = useLesson();
  const sample = store.kind === 'sample';
  const start = () => {
    store.update((s) => ({ ...s, lessons: { ...s.lessons, [n]: { ...(s.lessons[n] ?? { status: 'in_progress' }), readIntro: true } } }));
    window.scrollTo(0, 0);
  };
  return (
    <div className="app-shell paper">
      <TopBar lesson={n} />
      <main className="intro" id="main">
        <p className="eyebrow">{sample ? 'Try a lesson · no sign-up' : `Lesson ${n} of 6 · about ${content.minutes} minutes`}</p>
        <h1>{content.title}</h1>
        <div className="byline">Garrett</div>
        <Markdown text={section(content, 'Intro')} className="prose large" />
        <div className="intro-assignment">
          <h2>Your assignment</h2>
          <Markdown text={section(content, 'Assignment')} className="prose" />
        </div>
        <div className="row gap wrap">
          <button className="btn primary large" onClick={start}>
            {sample ? 'Open the order desk' : 'Start the assignment'} <Icon name="arrow" />
          </button>
          {sample && <span className="small muted">This sample has its own workspace. It won’t touch course progress.</span>}
        </div>
      </main>
    </div>
  );
}

function PanelTabs() {
  const { panel, setPanel, config } = useLesson();
  const tabs: { id: PanelId; label: string; icon: 'book' | 'build' | 'chat'; show: boolean }[] = [
    { id: 'lesson', label: 'Lesson', icon: 'book', show: true },
    { id: 'build', label: 'Build', icon: 'build', show: config.builder },
    { id: 'team', label: 'Ask the team', icon: 'chat', show: config.coworkers.length > 0 },
  ];
  return (
    <div className="panel-tabs desktop-only" role="tablist" aria-label="Side panel">
      {tabs
        .filter((t) => t.show)
        .map((t) => (
          <button key={t.id} role="tab" aria-selected={panel === t.id} className={panel === t.id ? 'on' : ''} onClick={() => setPanel(t.id)}>
            <Icon name={t.icon} size={14} /> {t.label}
          </button>
        ))}
    </div>
  );
}

type MobileView = 'lesson' | 'workspace' | 'build' | 'team';

function MobileNav() {
  const { panel, setPanel, config } = useLesson();
  const [view, setView] = useState<MobileView>('workspace');
  useEffect(() => {
    document.body.dataset.mobileView = view;
  }, [view]);
  useEffect(() => () => void delete document.body.dataset.mobileView, []);
  const items: { id: MobileView; label: string; icon: 'book' | 'table' | 'build' | 'chat'; show: boolean }[] = [
    { id: 'lesson', label: 'Lesson', icon: 'book', show: true },
    { id: 'workspace', label: 'Workspace', icon: 'table', show: true },
    { id: 'build', label: 'Build', icon: 'build', show: config.builder },
    { id: 'team', label: 'Team', icon: 'chat', show: config.coworkers.length > 0 },
  ];
  return (
    <nav className="mobile-nav mobile-only" aria-label="Lesson sections">
      {items
        .filter((i) => i.show)
        .map((i) => {
          const on = view === i.id && (i.id === 'workspace' || panel === i.id);
          return (
            <button
              key={i.id}
              aria-current={on ? 'page' : undefined}
              className={on ? 'on' : ''}
              onClick={() => {
                setView(i.id);
                if (i.id !== 'workspace') setPanel(i.id);
                window.scrollTo(0, 0);
              }}
            >
              <Icon name={i.icon} size={18} />
              <span>{i.label}</span>
            </button>
          );
        })}
    </nav>
  );
}

function Workspace() {
  const L = useLesson();
  const { config, tab, setTab, run, stale, n, role, setRole, markOpened } = L;
  useEffect(() => {
    if (tab === 'activity' && run) markOpened(`activity-l${n}`);
  }, [tab, run, n, markOpened]);
  const openReviews = run?.reviews.filter((r) => r.status === 'open').length ?? 0;
  const failed = run?.slack.filter((p) => p.status === 'failed').length ?? 0;

  return (
    <section className="workspace" aria-label="Workspace">
      <div className="ws-top">
        <div className="ws-title">
          <span className="ws-company">Fernhill Supply Co.</span>
          <span className="muted small"> · Order tracker</span>
        </div>
        {config.roles && (
          <div className="role-switch" role="radiogroup" aria-label="Working as">
            <span className="small muted">Working as</span>
            {(
              [
                ['operator', 'Jamie · order desk'],
                ['manager', 'Rosa · manager'],
              ] as const
            ).map(([r, label]) => (
              <label key={r} className={role === r ? 'on' : ''}>
                <input type="radio" name="role" checked={role === r} onChange={() => setRole(r)} />
                {label}
              </label>
            ))}
          </div>
        )}
        {config.scenario && (
          <div className="run-bar">
            {run && <Totals run={run} />}
            <button className={`btn ${!run || stale ? 'primary' : ''} run-btn`} onClick={L.runNow}>
              <Icon name="play" size={12} /> {run ? 'Run incoming orders again' : 'Run incoming orders'}
            </button>
          </div>
        )}
      </div>
      {stale && (
        <div className="stale-banner" role="status">
          <Icon name="alert" size={14} /> Your design changed since run {run?.runNumber}. Replay the same events to see what it does now.
        </div>
      )}
      <div className="ws-tabs" role="tablist" aria-label="Workspace views">
        {config.tabs.map((t) => (
          <button key={t} role="tab" id={`tab-${t}`} aria-selected={tab === t} aria-controls="ws-panel" className={tab === t ? 'on' : ''} onClick={() => { setTab(t); L.selectOrder(undefined); }}>
            {TAB_LABEL[t]}
            {t === 'review' && openReviews > 0 && (
              <span className="count" aria-label={`${openReviews} waiting`}>
                {openReviews}
              </span>
            )}
            {(t === 'slack' || t === 'activity') && failed > 0 && (
              <span className="count bad" aria-label={`${failed} failed`}>
                !
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="ws-body" id="ws-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'inbox' && <Inbox />}
        {tab === 'sheet' && <Sheet />}
        {tab === 'orders' && <Orders />}
        {tab === 'model' && <ModelView />}
        {tab === 'ask' && <AskData />}
        {tab === 'review' && <ReviewQueue />}
        {tab === 'views' && <Views />}
        {tab === 'slack' && <Slack />}
        {tab === 'rules' && <Rules />}
        {tab === 'ai' && <AiResults />}
        {tab === 'activity' && <Activity />}
        {tab === 'handoff' && <Handoff />}
      </div>
      {n === 3 && !run && tab === 'inbox' && (
        <p className="ws-hint">
          <Pill tone="accent" icon="arrow">
            Next
          </Pill>{' '}
          Open the three messages, then press <strong>Run incoming orders</strong>.
        </p>
      )}
    </section>
  );
}

export function NotFound() {
  return (
    <div className="app-shell paper">
      <main className="intro">
        <h1>That page isn’t here.</h1>
        <p>
          <Link to="/">Go to the course home</Link>
        </p>
      </main>
    </div>
  );
}
