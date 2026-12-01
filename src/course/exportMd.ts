// Exports the learner's workflow as readable Markdown. Deterministic: no AI involved.

import { triggerLabel } from '../engine/operations';
import { money } from '../engine/format';
import type { Design } from '../engine/types';
import type { CourseState, Handoff } from '../state/state';
import { evaluate } from './checks';
import { lessons } from './content';

const POLICY: Record<string, string> = {
  create_new: 'create another order',
  ignore: 'attach to the existing order',
  review: 'ask a person',
  discard: 'skip it',
  apply: 'update the order automatically',
  process: 'process like any other email',
};

export function handoffDraft(d: Design): Handoff {
  const auto: string[] = [];
  const people: string[] = [];
  if (d.ai.create_orders === 'auto') auto.push('Clean, typed POs become orders as soon as they arrive.');
  else people.push('Every new order waits for a person before it counts.');
  if (d.rules.duplicates === 'ignore') auto.push('Copies of a PO we already have (resends, Marcus’s forwards) are attached to the original order.');
  if (d.rules.changes === 'apply') auto.push('Revised POs update the order automatically; the earlier version stays in its history.');
  if (d.rules.changes === 'review') people.push('Revised POs wait in the review queue until someone applies them.');
  if (d.ai.use_uncertain_values === 'review') people.push('Anything AI couldn’t read clearly (smudged faxes) goes to review with the PDF.');
  if (d.ai.match_unknown_sku === 'review') people.push('Unknown product codes go to review; AI’s guess is shown but not applied.');
  if (d.ai.promise_delivery === 'review') people.push('Delivery-date requests get a drafted reply. Check Dale’s route sheet before sending.');
  if (d.rules.checks.includes('price_matches_catalog')) people.push('Prices that differ from the catalog go to review. Marcus approves price exceptions.');
  const warehouse = d.notifications.find((n) => n.trigger === 'order_active');
  if (warehouse) auto.push(`Active orders are posted to ${warehouse.channel} so the warehouse can pick.`);
  const views = d.views.map((v) => `“${v.name}”`).join(', ');
  return {
    automatic: auto.join(' ') || 'Nothing runs on its own yet.',
    people: (people.join(' ') || 'Nothing is routed to people yet.') + ' Jamie works the review queue first thing, oldest first.',
    whereToLook: `Failures show up in the activity log${views ? ` and in ${views}` : ''}. A failed Slack post can be retried, and reprocessing an email is safe: a copy of a known PO attaches instead of creating a new order.`,
    next: 'Watch how many revisions get approved without edits. After a few weeks of clean approvals, consider applying revised PDFs automatically.',
  };
}

function designMd(d: Design): string {
  const lines: string[] = [];
  lines.push('## Data model', '');
  for (const t of d.model.tables) {
    lines.push(`### ${t.name}`);
    for (const f of t.fields) {
      const link = f.linkTo ? ` → ${d.model.tables.find((x) => x.id === f.linkTo)?.name}` : '';
      lines.push(`- **${f.name}** (${f.type}${link})${f.binding ? '' : ' — filled in by people'}`);
    }
    lines.push('');
  }
  lines.push('## Rules', '');
  lines.push(`- An order is identified by: ${d.rules.identity.map((p) => (p === 'po_number' ? 'PO number' : p)).join(' + ')}`);
  lines.push(`- Exact copy of a known order: ${POLICY[d.rules.duplicates]}`);
  lines.push(`- Known order with different quantities or prices: ${POLICY[d.rules.changes]}`);
  lines.push(`- Emails forwarded by staff: ${POLICY[d.rules.forwards]}`);
  lines.push(`- Business checks: ${d.rules.checks.map((c) => (c === 'price_matches_catalog' ? 'price matches catalog' : 'quantity within usual range')).join(', ') || 'none'}`);
  lines.push('', '### What AI may do', '');
  const ai: Record<string, string> = {
    create_orders: 'Create orders from clean POs',
    use_uncertain_values: 'Use values it isn’t sure it read',
    match_unknown_sku: 'Match unknown product codes',
    promise_delivery: 'Answer delivery-date requests',
  };
  for (const [k, v] of Object.entries(d.ai)) lines.push(`- ${ai[k]}: ${v === 'auto' ? 'on its own' : 'asks a person'}`);
  lines.push('', '### Screens and notifications', '');
  lines.push(`- Review queue: ${d.reviewQueue.sort.replace('_', ' ')}`);
  lines.push(`- Original PDF: ${d.recordLayout.sourceDocument === 'beside' ? 'shown beside each order' : 'linked from each order'}`);
  for (const v of d.views) lines.push(`- Saved view “${v.name}”: ${v.filter.replace('_', ' ')}, ${v.sort.replace('_', ' ')}, for ${v.audience}`);
  for (const n of d.notifications) lines.push(`- Slack ${n.channel}: ${triggerLabel(n.trigger)} (includes ${n.includes.join(', ')})`);
  lines.push(`- Order desk can: ${d.permissions.operator.join(', ').replace(/_/g, ' ')}`);
  lines.push(`- Manager can: ${d.permissions.manager.join(', ').replace(/_/g, ' ')}`);
  return lines.join('\n');
}

export function exportMarkdown(s: CourseState): string {
  const out: string[] = [];
  out.push('# Fernhill Supply Co. — order workflow', '');
  out.push('_Exported from “How to Make Internal Software.” Fernhill is a fictional company._', '');
  out.push('## Workflow brief', '');
  out.push(`- **User:** ${s.brief.user || '—'}`);
  out.push(`- **Recurring problem:** ${s.brief.problem || '—'}`);
  out.push(`- **Smallest useful change:** ${s.brief.change || '—'}`);
  out.push(`- **Measure of improvement:** ${s.brief.measure || '—'}`);
  out.push('');
  out.push(designMd(s.design), '');
  out.push('## Test results', '');
  for (const l of lessons) {
    const ev = evaluate(l.n, s);
    out.push(`### Lesson ${l.n}: ${l.title}${ev.complete ? ' ✓' : ''}`);
    for (const c of ev.checks) out.push(`- [${c.pass ? 'x' : ' '}] ${c.label} — ${c.detail}`);
    out.push('');
  }
  const runs = Object.values(s.runs).flatMap((r) => (r?.history ?? []).slice(-1));
  if (runs.length) {
    out.push('### Latest runs', '');
    for (const r of runs) out.push(`- ${r.scenarioId}, run ${r.runNumber}: ${r.activeOrders} active orders, ${money(r.activeTotal)}, ${r.openReviews} in review`);
    out.push('');
  }
  out.push('## Handoff', '');
  out.push(`**What runs on its own.** ${s.handoff.automatic || '—'}`, '');
  out.push(`**What needs a person, and who.** ${s.handoff.people || '—'}`, '');
  out.push(`**Where to look when something breaks.** ${s.handoff.whereToLook || '—'}`, '');
  out.push(`**What I’d change next.** ${s.handoff.next || '—'}`, '');
  return out.join('\n');
}
