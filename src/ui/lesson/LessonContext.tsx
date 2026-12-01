import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { lessonConfig, type LessonConfig, type TabId } from '../../../content/lessons/config';
import { evaluate, type LessonEvaluation } from '../../course/checks';
import { lessonContent, type LessonContent } from '../../course/content';
import { ActionError, getScenario, isStale } from '../../engine/engine';
import { OperationError, type Operation } from '../../engine/operations';
import type { Design, Role, RunState, Scenario } from '../../engine/types';
import { applyDesignChange, runIncoming, setRun, undoLast, type BuilderTurn, type CourseState } from '../../state/state';
import { useStore, type Store } from '../../state/store';

export interface LessonApi {
  n: number;
  config: LessonConfig;
  content: LessonContent;
  store: Store;
  state: CourseState;
  design: Design;
  scenario?: Scenario;
  run?: RunState;
  stale: boolean;
  evaluation: LessonEvaluation;
  role: Role;
  setRole: (r: Role) => void;
  tab: TabId;
  setTab: (t: TabId) => void;
  selectedOrder?: string;
  selectOrder: (id?: string) => void;
  doc?: string;
  openDoc: (id?: string) => void;
  runNow: () => void;
  applyOps: (
    ops: Operation[],
    turn: Omit<BuilderTurn, 'id' | 'lesson' | 'status' | 'descriptions' | 'version'>,
  ) => { ok: true; descriptions: string[] } | { ok: false; error: string };
  addTurn: (turn: Omit<BuilderTurn, 'id' | 'lesson'>) => void;
  undo: () => string | undefined;
  act: (fn: (run: RunState, design: Design, role: Role) => RunState) => string | undefined;
  discover: (...ids: string[]) => void;
  markOpened: (id: string) => void;
  announce: (msg: string) => void;
  message: string;
  panel: PanelId;
  setPanel: (p: PanelId) => void;
}

export type PanelId = 'lesson' | 'build' | 'team';

const Ctx = createContext<LessonApi | null>(null);

export function useLesson(): LessonApi {
  const c = useContext(Ctx);
  if (!c) throw new Error('useLesson outside lesson');
  return c;
}

let turnSeq = 0;

export function LessonProvider({ n, children }: { n: number; children: ReactNode }) {
  const store = useStore();
  const { state, update } = store;
  const config = lessonConfig(n);
  const content = lessonContent(n);
  const scenario = config.scenario ? getScenario(config.scenario) : undefined;
  const run = config.scenario ? state.runs[config.scenario]?.current : undefined;
  const stale = !!run && isStale(run, state.design);
  const [tab, setTab] = useState<TabId>(config.firstTab);
  const [selectedOrder, selectOrder] = useState<string | undefined>();
  const [doc, openDoc] = useState<string | undefined>();
  const [message, setMessage] = useState('');
  const [panel, setPanel] = useState<PanelId>('lesson');
  const role = state.l4.role;

  const announce = useCallback((msg: string) => {
    setMessage('');
    setTimeout(() => setMessage(msg), 30);
  }, []);

  const setRole = useCallback((r: Role) => update((s) => ({ ...s, l4: { ...s.l4, role: r } })), [update]);

  const runNow = useCallback(() => {
    if (!config.scenario) return;
    const sc = config.scenario;
    update((s) => {
      const next = runIncoming(s, sc);
      return n === 6 ? { ...next, l6: {} } : next;
    });
    selectOrder(undefined);
    setTab(n === 5 ? 'ai' : n === 4 ? 'review' : 'activity');
    announce('Ran the incoming events against your current design.');
  }, [config.scenario, update, n, announce]);

  const addTurn = useCallback(
    (turn: Omit<BuilderTurn, 'id' | 'lesson'>) => {
      update((s) => ({ ...s, builder: [...s.builder, { ...turn, id: `t${Date.now()}-${turnSeq++}`, lesson: n }].slice(-60) }));
    },
    [update, n],
  );

  const applyOps: LessonApi['applyOps'] = (ops, turn) => {
    try {
      const { state: next, descriptions } = applyDesignChange(state, ops, turn.request, n);
      update(() => ({
        ...next,
        builder: [
          ...next.builder,
          { ...turn, id: `t${Date.now()}-${turnSeq++}`, lesson: n, status: 'applied' as const, descriptions, version: next.design.version },
        ].slice(-60),
      }));
      announce(`Changed: ${descriptions.join(' ')}`);
      return { ok: true, descriptions };
    } catch (e) {
      const msg = e instanceof OperationError ? e.message : 'That change couldn’t be applied.';
      return { ok: false, error: msg };
    }
  };

  const undo = () => {
    const { state: next, undone } = undoLast(state);
    if (!undone) return undefined;
    update(() => next);
    const text = `Undid: ${undone.descriptions.join(' ')}`;
    announce(text);
    return text;
  };

  const act: LessonApi['act'] = (fn) => {
    if (!run || !config.scenario) return 'Run incoming orders first.';
    try {
      const next = fn(run, state.design, role);
      if (next === run) return undefined;
      const sc = config.scenario;
      update((s) => setRun(s, sc, next));
      const last = next.actions[next.actions.length - 1];
      if (last) announce(last.text);
      return undefined;
    } catch (e) {
      const msg = e instanceof ActionError ? e.message : 'That action didn’t work.';
      announce(msg);
      return msg;
    }
  };

  const discover = useCallback(
    (...ids: string[]) =>
      update((s) => {
        const add = ids.filter((id) => !s.discoveries.includes(id));
        return add.length ? { ...s, discoveries: [...s.discoveries, ...add] } : s;
      }),
    [update],
  );

  const markOpened = useCallback(
    (id: string) => update((s) => (s.opened.includes(id) ? s : { ...s, opened: [...s.opened, id] })),
    [update],
  );

  const evaluation = useMemo(() => evaluate(n, state), [n, state]);

  const api: LessonApi = {
    n,
    config,
    content,
    store,
    state,
    design: state.design,
    scenario,
    run,
    stale,
    evaluation,
    role,
    setRole,
    tab,
    setTab,
    selectedOrder,
    selectOrder,
    doc,
    openDoc,
    runNow,
    applyOps,
    addTurn,
    undo,
    act,
    discover,
    markOpened,
    announce,
    message,
    panel,
    setPanel,
  };
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
