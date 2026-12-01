// Learner state: everything persisted in the browser. Course progress and the standalone
// sample live under different keys, so trying the sample never touches course progress.

import { seedDesign } from '../../content/case/seed-workspace';
import { runScenario, summarize } from '../engine/engine';
import { applyOperations, type Operation } from '../engine/operations';
import type { Design, Role, RunState, RunSummary, ScenarioId } from '../engine/types';

export const SCHEMA_VERSION = 1;

export interface Brief {
  user: string;
  problem: string;
  change: string;
  measure: string;
}

export interface Handoff {
  automatic: string;
  people: string;
  whereToLook: string;
  next: string;
}

export interface ChatTurn {
  from: 'learner' | 'coworker';
  text: string;
  mode?: 'live' | 'guided';
  reveals?: string[];
}

export interface BuilderTurn {
  id: string;
  lesson: number;
  request: string;
  source: 'ai' | 'guided' | 'reference' | 'direct';
  status: 'applied' | 'clarify' | 'unsupported' | 'error' | 'undone';
  descriptions?: string[];
  message?: string;
  options?: { label: string; request: string }[];
  version?: number; // design version this change produced
}

export interface HistoryEntry {
  before: Design;
  version: number; // version after the change
  label: string;
  descriptions: string[];
  lesson: number;
}

export interface ScenarioRuns {
  current?: RunState;
  history: RunSummary[];
}

export interface LessonProgress {
  status: 'not_started' | 'in_progress' | 'complete';
  readIntro?: boolean;
  completedAt?: string;
  adoptedReference?: boolean;
}

export interface CourseState {
  schemaVersion: number;
  kind: 'course' | 'sample';
  lastLesson?: number;
  design: Design;
  history: HistoryEntry[];
  runs: Partial<Record<ScenarioId, ScenarioRuns>>;
  lessons: Record<string, LessonProgress>;
  brief: Brief;
  discoveries: string[];
  interviews: Record<string, ChatTurn[]>;
  builder: BuilderTurn[];
  handoff: Handoff;
  l2Asked: string[]; // SKUs the learner asked about
  l4: { role: Role; managerOpened?: string };
  l6: { retried?: boolean };
  opened: string[]; // evidence the learner has opened (message ids, 'sheet', etc.)
}

export function freshState(kind: 'course' | 'sample'): CourseState {
  return {
    schemaVersion: SCHEMA_VERSION,
    kind,
    design: seedDesign(),
    history: [],
    runs: {},
    lessons: {},
    brief: { user: '', problem: '', change: '', measure: '' },
    discoveries: [],
    interviews: {},
    builder: [],
    handoff: { automatic: '', people: '', whereToLook: '', next: '' },
    l2Asked: [],
    l4: { role: 'operator' },
    l6: {},
    opened: [],
  };
}

export const STORAGE_KEYS = {
  course: 'hmis.course',
  sample: 'hmis.sample.lesson3',
} as const;

/** Upgrade older saved state. Add a case for each schema bump. */
export function migrate(raw: unknown): CourseState | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<CourseState>;
  if (typeof s.schemaVersion !== 'number') return null;
  if (s.schemaVersion > SCHEMA_VERSION) return null;
  // v1 is current. Future: if (s.schemaVersion === 1) { ...; s.schemaVersion = 2 }
  const base = freshState(s.kind === 'sample' ? 'sample' : 'course');
  return { ...base, ...s, schemaVersion: SCHEMA_VERSION } as CourseState;
}

export function load(key: string, kind: 'course' | 'sample'): { state: CourseState; recovered?: string } {
  try {
    const text = localStorage.getItem(key);
    if (!text) return { state: freshState(kind) };
    const parsed = migrate(JSON.parse(text));
    if (parsed) return { state: parsed };
    localStorage.setItem(`${key}.backup`, text);
    return { state: freshState(kind), recovered: 'Saved progress was from an incompatible version. A backup was kept and a fresh workspace started.' };
  } catch {
    return { state: freshState(kind) };
  }
}

export function save(key: string, state: CourseState) {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Storage full or blocked: the session still works, it just won't persist.
  }
}

// ------------------------------------------------------------------ transitions (pure)

export function applyDesignChange(
  state: CourseState,
  ops: Operation[] | unknown,
  label: string,
  lesson: number,
): { state: CourseState; descriptions: string[] } {
  const { design, descriptions } = applyOperations(state.design, ops);
  const entry: HistoryEntry = { before: state.design, version: design.version, label, descriptions, lesson };
  return {
    state: { ...state, design, history: [...state.history, entry].slice(-40) },
    descriptions,
  };
}

export function undoLast(state: CourseState): { state: CourseState; undone?: HistoryEntry } {
  const last = state.history[state.history.length - 1];
  if (!last) return { state };
  const restored: Design = { ...structuredClone(last.before), version: state.design.version + 1 };
  return {
    state: {
      ...state,
      design: restored,
      history: state.history.slice(0, -1),
      builder: state.builder.map((t) => (t.version === last.version && t.status === 'applied' ? { ...t, status: 'undone' } : t)),
    },
    undone: last,
  };
}

/** Changes made since the given run's design version, for labeling runs. */
export function changesSince(state: CourseState, version: number): string[] {
  return state.history.filter((h) => h.version > version).flatMap((h) => h.descriptions);
}

export function runIncoming(state: CourseState, scenarioId: ScenarioId): CourseState {
  const prev = state.runs[scenarioId];
  const runNumber = (prev?.history.length ?? 0) + 1;
  const run = runScenario(state.design, scenarioId, runNumber);
  const lastVersion = prev?.history[prev.history.length - 1]?.designVersion;
  const note =
    lastVersion === undefined
      ? 'Starting design'
      : lastVersion === state.design.version
        ? 'Same design as the previous run'
        : changesSince(state, lastVersion).join(' ') || 'Design changed';
  const summary = summarize(run, note);
  return {
    ...state,
    runs: { ...state.runs, [scenarioId]: { current: run, history: [...(prev?.history ?? []), summary].slice(-12) } },
  };
}

export function setRun(state: CourseState, scenarioId: ScenarioId, run: RunState): CourseState {
  const prev = state.runs[scenarioId] ?? { history: [] };
  return { ...state, runs: { ...state.runs, [scenarioId]: { ...prev, current: run } } };
}
