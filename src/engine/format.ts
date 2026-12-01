// Formatting helpers. Times in fixtures are local wall-clock strings ("2026-11-16T08:12"),
// parsed by hand so the simulation reads the same in every timezone.

import type { Cents, OrderLine } from './types';

export function money(c: Cents): string {
  const neg = c < 0;
  const abs = Math.abs(Math.round(c));
  const dollars = Math.floor(abs / 100).toLocaleString('en-US');
  const cents = String(abs % 100).padStart(2, '0');
  return `${neg ? '−' : ''}$${dollars}.${cents}`;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parts(iso: string) {
  const [d, t = '00:00'] = iso.split('T');
  const [y, m, day] = d.split('-').map(Number);
  const [hh, mm] = t.split(':').map(Number);
  return { y, m, day, hh, mm };
}

export function minutesOf(iso: string): number {
  const { y, m, day, hh, mm } = parts(iso);
  return Date.UTC(y, m - 1, day, hh, mm) / 60000;
}

export function fmtDate(iso: string): string {
  const { y, m, day } = parts(iso);
  const dow = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
  return `${DAYS[dow]} ${MONTHS[m - 1]} ${day}`;
}

export function fmtTime(iso: string): string {
  const { hh, mm } = parts(iso);
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`;
}

export function fmtDateTime(iso: string): string {
  return `${fmtDate(iso)}, ${fmtTime(iso)}`;
}

export function fmtShortDate(iso: string): string {
  const { y, m, day } = parts(iso);
  return `${m}/${day}/${y}`;
}

export function age(fromIso: string, nowIso: string): string {
  const mins = Math.max(0, minutesOf(nowIso) - minutesOf(fromIso));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h} hr`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? '' : 's'}`;
}

export function linesTotal(lines: OrderLine[]): Cents {
  return lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
}

export function linesText(lines: OrderLine[]): string {
  return lines.map((l) => `${l.qty} × ${l.sku}`).join(', ');
}

export function lineChangeText(before: OrderLine[], after: OrderLine[]): string {
  const skus = [...new Set([...before, ...after].map((l) => l.sku))];
  const parts: string[] = [];
  for (const sku of skus) {
    const a = before.find((l) => l.sku === sku);
    const b = after.find((l) => l.sku === sku);
    if (a && b && a.qty !== b.qty) parts.push(`${sku} ${a.qty} → ${b.qty}`);
    else if (a && b && a.unitPrice !== b.unitPrice) parts.push(`${sku} ${money(a.unitPrice)} → ${money(b.unitPrice)}`);
    else if (!a && b) parts.push(`added ${b.qty} × ${sku}`);
    else if (a && !b) parts.push(`removed ${sku}`);
  }
  return parts.join(', ') || 'no line changes';
}

export function firstName(name: string) {
  return name.split(' ')[0];
}
