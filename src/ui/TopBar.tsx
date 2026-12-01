import { useState } from 'react';
import { useAiAvailable } from '../api';
import { lessons } from '../course/content';
import { navigate, Link } from '../router';
import { useCourseStore, useStore } from '../state/store';
import { seedDesign } from '../../content/case/seed-workspace';
import { Icon, Modal, Pill } from './common';

export function TopBar({ lesson }: { lesson?: number }) {
  const store = useStore();
  const ai = useAiAvailable();
  const [mapOpen, setMapOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const sample = store.kind === 'sample';
  return (
    <header className="topbar">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Link to="/" className="brand">
        How to Make Internal Software
      </Link>
      <div className="topbar-mid">
        {sample ? (
          <Pill tone="accent">Sample lesson</Pill>
        ) : (
          lesson && (
            <span className="small muted desktop-only">
              Lesson {lesson} of 6 · {lessons.find((l) => l.n === lesson)?.short}
            </span>
          )
        )}
      </div>
      <div className="topbar-right">
        {ai.loaded && (
          <span className="desktop-only">
            <Pill tone={ai.ai ? 'accent' : 'muted'} icon={ai.ai ? 'sparkle' : 'book'}>
              {ai.ai ? 'Live AI' : 'Guided mode'}
            </Pill>
          </span>
        )}
        <button className="btn ghost small" onClick={() => setMapOpen(true)} aria-label="Course map">
          <Icon name="map" size={14} /> <span className="desktop-only">Course map</span>
        </button>
        <button className="btn ghost small" onClick={() => setConfirm(true)} aria-label="Reset">
          <Icon name="retry" size={14} /> <span className="desktop-only">Reset</span>
        </button>
      </div>
      {mapOpen && (
        <Modal title="Course map" onClose={() => setMapOpen(false)}>
          <CourseMapList onPick={() => setMapOpen(false)} />
        </Modal>
      )}
      {confirm && (
        <Modal title={sample ? 'Reset the sample?' : 'Reset?'} onClose={() => setConfirm(false)}>
          {sample ? (
            <p>This clears the sample workspace and starts it fresh. Your course progress isn’t affected.</p>
          ) : (
            <p>
              Choose what to reset. Resetting the workspace puts the tracker back the way Marcus built it and clears every run. Your brief and interview notes stay. Resetting everything also clears your brief, notes, and progress.
            </p>
          )}
          <div className="row gap wrap">
            <button
              className="btn"
              onClick={() => {
                if (sample) store.reset();
                else
                  store.update((s) => ({
                    ...s,
                    design: { ...seedDesign(), version: s.design.version + 1 },
                    history: [],
                    runs: {},
                    l6: {},
                    l2Asked: [],
                    l4: { role: 'operator' },
                  }));
                setConfirm(false);
              }}
            >
              {sample ? 'Reset the sample' : 'Reset the workspace'}
            </button>
            {!sample && (
              <button
                className="btn danger"
                onClick={() => {
                  store.reset();
                  setConfirm(false);
                  navigate('/');
                }}
              >
                Reset everything
              </button>
            )}
            <button className="btn ghost" onClick={() => setConfirm(false)}>
              Cancel
            </button>
          </div>
        </Modal>
      )}
    </header>
  );
}

export function CourseMapList({ onPick }: { onPick?: () => void }) {
  return <CourseMapInner onPick={onPick} />;
}

function CourseMapInner({ onPick }: { onPick?: () => void }) {
  const { state } = useCourseStore();
  return (
    <ol className="course-map">
      {lessons.map((l) => {
        const st = state.lessons[l.n]?.status ?? 'not_started';
        return (
          <li key={l.n} className={st}>
            <Link to={`/lesson/${l.n}`} onClick={onPick}>
              <span className="map-num">{st === 'complete' ? <Icon name="check" size={14} /> : l.n}</span>
              <span className="map-text">
                <span className="map-title">{l.title}</span>
                <span className="small muted">
                  {st === 'complete' ? 'Complete' : st === 'in_progress' ? 'In progress' : 'Not started'} · about {l.minutes} min
                  {l.n === 3 ? ' · free sample available' : ''}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
