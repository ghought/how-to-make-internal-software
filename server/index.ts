// One service: serves the React app and a thin JSON API for AI features.
// In development it runs Vite as middleware on the same port.

import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { builderRequest, handleBuilder, handleHint, handleInterview, hintRequest, interviewRequest } from './handlers';
import { AiError, aiConfig } from './openrouter';

const app = express();
const PORT = Number(process.env.PORT) || 5173;
const isProd = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use('/api', express.json({ limit: '64kb' }));
app.use('/api', (err: Error & { type?: string }, _req: Request, res: Response, next: NextFunction) => {
  if (err?.type === 'entity.too.large') return void res.status(413).json({ error: 'That request is too large.', kind: 'too_large' });
  if (err) return void res.status(400).json({ error: 'That request wasn’t valid JSON.', kind: 'bad_request' });
  next();
});

// ------------------------------------------------------------------ rate limiting (in memory)

const PER_MINUTE = Number(process.env.AI_REQUESTS_PER_MINUTE) || 12;
const PER_DAY = Number(process.env.AI_REQUESTS_PER_DAY) || 300;
const hits = new Map<string, number[]>();

function rateLimit(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip ?? 'unknown';
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 86_400_000);
  const lastMinute = list.filter((t) => now - t < 60_000).length;
  if (lastMinute >= PER_MINUTE || list.length >= PER_DAY) {
    res.status(429).json({
      error: lastMinute >= PER_MINUTE ? 'Too many AI requests in the last minute. Wait a moment and try again.' : 'Daily AI limit reached for this visitor. Guided mode still works.',
      kind: 'rate_limited',
    });
    return;
  }
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < 86_400_000)) hits.delete(k);
  next();
}

// ------------------------------------------------------------------ routes

app.get('/api/health', (_req, res) => {
  const { key, model } = aiConfig();
  res.json({ ok: true, ai: Boolean(key), model: key ? model : null });
});

function route<T>(schema: { safeParse: (x: unknown) => { success: boolean; data?: T; error?: unknown } }, fn: (input: T) => Promise<unknown>) {
  return async (req: Request, res: Response) => {
    if (!aiConfig().key) {
      res.status(503).json({ error: 'Live AI is not configured on this server. Guided mode still works.', kind: 'not_configured' });
      return;
    }
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'That request was missing something or too long.', kind: 'bad_request' });
      return;
    }
    try {
      res.json(await fn(parsed.data as T));
    } catch (e) {
      if (e instanceof AiError) {
        res.status(e.status).json({ error: e.message, kind: e.kind });
      } else {
        console.error(e);
        res.status(500).json({ error: 'Something went wrong on the server.', kind: 'server' });
      }
    }
  };
}

app.post('/api/builder', rateLimit, route(builderRequest, handleBuilder));
app.post('/api/interview', rateLimit, route(interviewRequest, handleInterview));
app.post('/api/hint', rateLimit, route(hintRequest, handleHint));
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// ------------------------------------------------------------------ app

async function start() {
  if (isProd) {
    const dist = join(process.cwd(), 'dist');
    if (!existsSync(dist)) throw new Error('dist/ not found. Run `npm run build` first.');
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get('*', (_req, res) => res.sendFile(join(dist, 'index.html')));
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  }
  app.listen(PORT, () => {
    const { key, model } = aiConfig();
    console.log(`How to Make Internal Software → http://localhost:${PORT}`);
    console.log(key ? `Live AI: on (${model})` : 'Live AI: off (guided mode). Set OPENROUTER_API_KEY to enable.');
  });
}

start().catch((e) => {
  console.error(e);
  process.exit(1);
});
