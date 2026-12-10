// ─── dates.js ─────────────────────────────────────────
// Date helpers shared by all modules. Dates are stored as local
// "YYYY-MM-DD" strings so they sort and compare as text.
import { settings } from './settings.js';

export function toISODate(d) {
  if (!d) return '';
  if (typeof d === 'string') {
    const parts = d.trim().split('-');
    if (parts.length === 3) return `${parts[0]}-${String(parts[1]).padStart(2, '0')}-${String(parts[2]).padStart(2, '0')}`;
  }
  const o = d instanceof Date ? d : new Date(d);
  if (isNaN(o.getTime())) return '';
  return `${o.getFullYear()}-${String(o.getMonth() + 1).padStart(2, '0')}-${String(o.getDate()).padStart(2, '0')}`;
}

export const todayISO = () => toISODate(new Date());

export function parseISODate(iso) {
  if (!iso) return new Date();
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso, n) {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/** Whole days from today to iso (negative = past). */
export function daysUntil(iso) {
  return Math.round((parseISODate(iso) - parseISODate(todayISO())) / 86400000);
}

/** First day of the week containing `date`, honouring the user's week-start setting. */
export function startOfWeek(date) {
  const d = date instanceof Date ? new Date(date) : parseISODate(date);
  d.setHours(0, 0, 0, 0);
  const diff = (d.getDay() - settings.weekStart + 7) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}

/** Start date of the week `offset` weeks from the current one. */
export function weekStartDate(offset = 0) {
  const d = startOfWeek(new Date());
  d.setDate(d.getDate() + offset * 7);
  return d;
}

/** ISO strings of the 7 days of the week `offset` weeks from now. */
export function weekDays(offset = 0) {
  const s = toISODate(weekStartDate(offset));
  return Array.from({ length: 7 }, (_, i) => addDays(s, i));
}

export function getWeekNumber(d) {
  const onejan = new Date(d.getFullYear(), 0, 1);
  return Math.ceil((((d - onejan) / 86400000) + onejan.getDay() + 1) / 7);
}

/** Legacy Sunday-based week key (kept so existing notes & invite codes still match). */
export function getWeekKeyForDate(d, offset = 0) {
  const o = d instanceof Date ? new Date(d) : parseISODate(d);
  o.setDate(o.getDate() - o.getDay() + offset * 7);
  return `${o.getFullYear()}-W${getWeekNumber(o)}`;
}
