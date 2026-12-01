import { usePath } from './router';
import { ActiveStoreProvider, StoresProvider, useCourseStore, useSampleStore } from './state/store';
import { Home } from './ui/Home';
import { LessonPage, NotFound } from './ui/lesson/LessonPage';
import { ErrorBoundary } from './ui/ErrorBoundary';

function Routes() {
  const path = usePath();
  const course = useCourseStore();
  const sample = useSampleStore();

  const lesson = path.match(/^\/lesson\/([1-6])\/?$/);
  if (lesson) {
    const n = Number(lesson[1]);
    return (
      <ActiveStoreProvider value={course}>
        <LessonPage key={`course-${n}`} n={n} />
      </ActiveStoreProvider>
    );
  }
  if (/^\/try\/keep-the-pdf\/?$/.test(path)) {
    return (
      <ActiveStoreProvider value={sample}>
        <LessonPage key="sample-3" n={3} />
      </ActiveStoreProvider>
    );
  }
  if (path === '/' || path === '/course') return <Home />;
  return (
    <ActiveStoreProvider value={course}>
      <NotFound />
    </ActiveStoreProvider>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <StoresProvider>
        <Routes />
      </StoresProvider>
    </ErrorBoundary>
  );
}
