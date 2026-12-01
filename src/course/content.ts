// Loads lesson prose from content/lessons/*.md. Each file has a small front matter block and
// sections introduced by "## Heading". Garrett edits the Markdown; the UI reads sections by name.

export interface LessonContent {
  n: number;
  title: string;
  short: string;
  minutes: number;
  sections: Record<string, string>;
}

export function parseLesson(n: number, raw: string): LessonContent {
  const fm = raw.match(/^---\n([\s\S]*?)\n---\n/);
  const meta: Record<string, string> = {};
  if (fm) {
    for (const line of fm[1].split('\n')) {
      const i = line.indexOf(':');
      if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
  }
  const body = fm ? raw.slice(fm[0].length) : raw;
  const sections: Record<string, string> = {};
  const parts = body.split(/^## /m).slice(1);
  for (const p of parts) {
    const nl = p.indexOf('\n');
    const heading = normHeading(p.slice(0, nl));
    sections[heading] = p.slice(nl + 1).trim();
  }
  return {
    n,
    title: meta.title ?? `Lesson ${n}`,
    short: meta.short ?? meta.title ?? `Lesson ${n}`,
    minutes: Number(meta.minutes ?? 15),
    sections,
  };
}

const files = import.meta.glob('../../content/lessons/*.md', { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>;

export const lessons: LessonContent[] = Object.entries(files)
  .map(([path, raw]) => {
    const n = Number(path.match(/\/(\d+)-[^/]+\.md$/)?.[1]);
    return parseLesson(n, raw);
  })
  .sort((a, b) => a.n - b.n);

export function lessonContent(n: number): LessonContent {
  const l = lessons.find((x) => x.n === n);
  if (!l) throw new Error(`No lesson ${n}`);
  return l;
}

function normHeading(h: string) {
  return h.trim().toLowerCase().replace(/[’‘]/g, "'");
}

export function section(l: LessonContent, name: string): string {
  return l.sections[normHeading(name)] ?? '';
}
