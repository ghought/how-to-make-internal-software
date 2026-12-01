# How to Make Internal Software

A hands-on, browser-based course taught by Garrett. Learners join **Fernhill Supply Co.**, a fictional 14-person kitchen-supply wholesaler. They investigate how orders really arrive, build better order-tracking software by describing what they want, run it against a repeatable inbox, and watch it hold up during a simulated workday.

- Six lessons, one persistent workspace.
- Lesson 3, "The customer can keep sending the PDF," is also a free sample at `/try/keep-the-pdf`. It has its own workspace and never touches course progress.
- The whole course works without an AI key, in **guided mode**. With an OpenRouter key, the builder, coworker interviews, and coach hints use a live model.

## Run it

Requires Node 20 or newer.

```bash
npm install
cp .env.example .env    # optional: add OPENROUTER_API_KEY for live AI
npm run dev             # http://localhost:5173
```

`npm run dev` starts one Express server with Vite as middleware, so the app and the API share a port.

| Script | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm test` | Engine, operation-validation, and lesson-completion tests (Vitest) |
| `npm run typecheck` | TypeScript, no emit |
| `npm run build` | Builds the client to `dist/` and the server to `dist-server/` |
| `npm start` | Runs the production build (`NODE_ENV=production`) |

## Environment

| Variable | Default | Notes |
|---|---|---|
| `OPENROUTER_API_KEY` | (empty) | Server-side only. Without it, the course runs in guided mode. |
| `OPENROUTER_MODEL` | `anthropic/claude-sonnet-5.5` | Any OpenRouter model that supports `response_format` (structured outputs) and `max_tokens`. |
| `OPENROUTER_SITE_URL` | (empty) | Optional `HTTP-Referer` attribution. |
| `AI_REQUESTS_PER_MINUTE` | `12` | Per visitor IP, in memory. |
| `AI_REQUESTS_PER_DAY` | `300` | Per visitor IP, in memory. |
| `PORT` | `5173` | Railway sets this automatically. |

## Deploy to Railway

1. Push this repo to GitHub and create a Railway project from it.
2. Railway reads `railway.json`, which runs `npm ci && npm run build`, then `npm start`. The health check is `/api/health`.
3. In the service's **Variables**, add `OPENROUTER_API_KEY` (and optionally `OPENROUTER_MODEL`). Leave it out to run guided-only.
4. Generate a domain. Learner progress is stored in each visitor's browser, so there's no database to provision.

The service is stateless. The only server state is the in-memory rate limiter, which resets on deploy.

## Static preview on GitHub Pages

`.github/workflows/pages.yml` runs the tests, then `npm run build:pages`, and deploys `dist-pages/` to https://ghought.github.io/how-to-make-internal-software/ on every push to `main`. Pages has no server, so this copy always runs in guided mode and never sees an API key. For live AI, use the Railway deploy.

`build:pages` sets `VITE_BASE=/how-to-make-internal-software/` (rename it if the repo is renamed) and `VITE_STATIC=1`, and copies `index.html` to `404.html` so deep links like `/lesson/3` load.

## How it's built

```
content/                 ← Garrett edits these
  lessons/1-watch.md …   lesson prose: Intro, Assignment, Evidence, Check, How I'd build it, When I'd change it
  lessons/config.ts      which tabs/coworkers each lesson shows, and the guided suggestions
  case/                  the fictional business: company, emails, documents, coworkers, scenarios,
                         Rosa's spreadsheet, and the seed workspace (Marcus's flawed tracker)
src/engine/              deterministic simulation (no AI, no clock)
  types.ts               Design (model, rules, AI permissions, views, notifications, permissions) and RunState
  operations.ts          the bounded set of builder operations, validated with zod and applied atomically
  engine.ts              replays a scenario's events against a design; operator actions (approve, edit, retry…)
src/course/              lesson checks, reference approaches, Markdown export
src/state/               browser persistence (schema-versioned), undo history, run history
src/ui/                  React components
server/                  Express: /api/builder, /api/interview, /api/hint, /api/health; OpenRouter client
tests/                   Vitest
```

### Design vs. run

A workspace has two halves. The **design** is what the learner built. The **run** is what happened when a scenario's fixed events were processed with that design. "Run incoming orders" throws away the run and replays the same events against the current design, so results are repeatable. Each run's summary is kept, and the app explains in plain English what changed between runs.

### How the builder stays safe

1. The learner's request goes to `/api/builder` along with a compact description of their design.
2. The model must answer with JSON in one of four shapes: `operations`, `clarify`, `no_change`, or `unsupported`. Operations come back as a JSON string (`operations_json`), not a typed array: a schema covering all 21 operation shapes is too large for providers' structured-output grammars, and an untyped array of objects comes back as empty `{}`.
3. The server validates operations against the zod schema and dry-runs them on the design. If they fail, it asks the model once to fix them.
4. The client applies them atomically. The text the learner sees ("Changed: …") comes from the app's own description of what it applied, never from the model.
5. Nothing the model returns is executed as code. Every change can be undone.

Guided suggestions and the "Use this approach" button go through exactly the same operations.

### Coworkers

Each coworker in `content/case/coworkers.ts` has a role, beliefs (some wrong), facts with ids, things they don't know, and authored guided Q&A. Live interviews are grounded in those fields only, and the model reports which fact ids its answer revealed. Ids are validated before they're added to the learner's notes. Coaching hints come from a separate endpoint and prompt, so a coworker never hands out the instructor's solution.

## Editing the course

- **Lesson text:** edit `content/lessons/N-*.md`. Keep the `## Intro`, `## Assignment`, `## Evidence`, `## Check`, `## How I'd build it`, and `## When I'd change it` headings. Lesson 2 also has `## Terms you'll meet`. A test checks that each intro is 100–180 words.
- **Emails and POs:** `content/case/emails.ts` and `content/case/documents.ts`. Prices are in cents. To make AI "misread" something, add an `extraction` override to the email.
- **Scenarios:** `content/case/scenarios.ts` lists which events each lesson replays, in order.
- **Coworkers:** `content/case/coworkers.ts`. Add a fact, then a guided question that `reveals` it.
- **Guided suggestions:** `content/lessons/config.ts`. Each suggestion is a sentence plus the operations it applies. Some are deliberately imperfect.
- **Reference approach:** `src/course/reference.ts`.
- **Pass/fail checks:** `src/course/checks.ts`.

Run `npm test` after editing. The tests verify that every guided suggestion still applies cleanly and that every lesson can still be completed.

## What's verified

- `npm test` runs 42 tests. They cover the $1,470 flawed run, the $630 auto-apply run, the $420-plus-pending review run, approve-exactly-once, the discard rule failing the revision test, sender identity, Lesson 2's FS-22 answer (10 flat vs. 22 modeled), Lesson 4's operator and manager paths, all five Lesson 5 fixtures, Lesson 6's safe retry and the duplicate a bad rule causes, undo, replay history, JSON round-trip and migration, operation validation and atomicity, and all six lesson completion paths.
- Typecheck and production build pass.
- The free sample and every lesson were exercised in a browser at desktop and phone widths, in guided mode.
- Live AI was verified against OpenRouter with `anthropic/claude-sonnet-5.5`, in dev and in the production build:
  - **Builder:** typed requests produced valid operations (review path, apply path, PDF beside, line items, Slack alert). A vague request got a clarifying question, and "email the customer" was declined with the closest alternative. In the browser, a live-built design ran to $420 with the change pending, and approving it gave $630 and completed the sample.
  - **Interviews:** answers stayed in character and grounded. Coworkers said "ask Jamie" instead of inventing answers, refused to hand over the solution, and reported valid fact ids that landed in the learner's notes.
  - **Hints:** these nudge toward the failing check without giving the answer.
- OpenRouter's error reason is logged server-side (never the key). Learners see a plain message.

## Known limitations

- Current Claude models on OpenRouter reject `temperature`, so the server doesn't send it. The server sets `provider.require_parameters`, so a model that lacks `response_format` or `max_tokens` will fail with a logged 404 ("No endpoints found that can handle the requested parameters").

- Progress lives in the browser's `localStorage`. Clearing site data resets it, and it doesn't sync across devices.
- The rate limiter is in memory and per instance.
- The builder supports a fixed set of operations (see `src/engine/operations.ts`). Requests outside that set get a plain "can't do that here" answer.
- Learners can edit quantities and prices on records, but there's no free-form record creation.
