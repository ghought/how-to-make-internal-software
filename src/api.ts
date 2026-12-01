// Client for the thin server API. Every AI call can fail; callers keep the learner's work
// and offer retry or guided actions.

import { useEffect, useState } from 'react';
import type { Operation } from './engine/operations';
import type { Design } from './engine/types';

export class ApiError extends Error {
  constructor(message: string, public kind: string) {
    super(message);
  }
}

/** A static build (GitHub Pages) has no server, so it never calls the API and runs in guided mode. */
export const STATIC_SITE = import.meta.env.VITE_STATIC === '1';

async function post<T>(path: string, body: unknown): Promise<T> {
  if (STATIC_SITE) throw new ApiError('Live AI isn’t available on this static preview. Guided mode still works.', 'not_configured');
  let res: Response;
  try {
    res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new ApiError('Couldn’t reach the server. Check your connection.', 'network');
  }
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* ignore */
  }
  if (!res.ok) throw new ApiError(data?.error ?? `The server answered ${res.status}.`, data?.kind ?? 'server');
  return data as T;
}

export type BuilderReply =
  | { kind: 'operations'; operations: Operation[] }
  | { kind: 'clarify'; question: string; options: string[] }
  | { kind: 'no_change'; message: string }
  | { kind: 'unsupported'; message: string };

export function askBuilder(body: { lesson: number; request: string; design: Design; recent: { request: string; outcome: string }[] }) {
  return post<BuilderReply>('/api/builder', body);
}

export function askCoworker(body: {
  coworker: string;
  question: string;
  lesson: number;
  history: { from: 'learner' | 'coworker'; text: string }[];
}) {
  return post<{ answer: string; reveals: string[] }>('/api/interview', body);
}

export function askHint(body: { lesson: number; failing: { label: string; detail: string }[] }) {
  return post<{ hint: string }>('/api/hint', body);
}

let healthPromise: Promise<{ ai: boolean; model: string | null }> | null = null;
export function health() {
  if (STATIC_SITE) return (healthPromise ??= Promise.resolve({ ai: false, model: null }));
  healthPromise ??= fetch('/api/health')
    .then((r) => r.json())
    .catch(() => ({ ai: false, model: null }));
  return healthPromise;
}

export function useAiAvailable() {
  const [state, setState] = useState<{ ai: boolean; model: string | null; loaded: boolean }>({ ai: false, model: null, loaded: false });
  useEffect(() => {
    let live = true;
    health().then((h) => live && setState({ ai: !!h.ai, model: h.model, loaded: true }));
    return () => {
      live = false;
    };
  }, []);
  return state;
}
