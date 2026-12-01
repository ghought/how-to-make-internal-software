import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { freshState, load, save, STORAGE_KEYS, type CourseState } from './state';

export interface Store {
  kind: 'course' | 'sample';
  state: CourseState;
  update: (fn: (s: CourseState) => CourseState) => void;
  reset: () => void;
  notice?: string;
}

const CourseCtx = createContext<Store | null>(null);
const SampleCtx = createContext<Store | null>(null);

function useStoreState(kind: 'course' | 'sample'): Store {
  const key = STORAGE_KEYS[kind];
  const initial = useRef(load(key, kind));
  const [state, setState] = useState<CourseState>(initial.current.state);
  useEffect(() => {
    const t = setTimeout(() => save(key, state), 120);
    return () => clearTimeout(t);
  }, [key, state]);
  // Flush on page hide so a refresh right after an action keeps it.
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    const flush = () => save(key, latest.current);
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [key]);
  const update = useCallback((fn: (s: CourseState) => CourseState) => setState((s) => fn(s)), []);
  const reset = useCallback(() => {
    const f = freshState(kind);
    save(key, f);
    setState(f);
  }, [key, kind]);
  return useMemo(() => ({ kind, state, update, reset, notice: initial.current.recovered }), [kind, state, update, reset]);
}

export function StoresProvider({ children }: { children: ReactNode }) {
  const course = useStoreState('course');
  const sample = useStoreState('sample');
  return (
    <CourseCtx.Provider value={course}>
      <SampleCtx.Provider value={sample}>{children}</SampleCtx.Provider>
    </CourseCtx.Provider>
  );
}

export function useCourseStore(): Store {
  const s = useContext(CourseCtx);
  if (!s) throw new Error('No course store');
  return s;
}

export function useSampleStore(): Store {
  const s = useContext(SampleCtx);
  if (!s) throw new Error('No sample store');
  return s;
}

/** The store for whatever lesson is currently on screen. */
const ActiveCtx = createContext<Store | null>(null);
export const ActiveStoreProvider = ActiveCtx.Provider;
export function useStore(): Store {
  const s = useContext(ActiveCtx);
  if (!s) throw new Error('No active store');
  return s;
}
