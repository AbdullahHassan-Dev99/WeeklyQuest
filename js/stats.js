// ─── stats.js ─────────────────────────────────────────
// Statistics tab: study minutes per day, per subject, by hour of day,
// and a GitHub-style activity heatmap. Plain SVG, sized to the container.
import { store, on } from './store.js';
import { settings } from './settings.js';
import { t, locale, dayNamesShort } from './i18n.js';
import { toISODate, todayISO, parseISODate, addDays, startOfWeek, weekDays } from './dates.js';
import { minutesInDays } from './study.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
let weekOffset = 0;

// ─── Tooltip ───
let tip;
function showTip(evt, html) {
  tip ||= $('chart-tip');
  tip.innerHTML = html;
  tip.classList.remove('hidden');
  const x = Math.min(evt.clientX + 12, window.innerWidth - tip.offsetWidth - 8);
  const y = Math.max(8, evt.clientY - tip.offsetHeight - 12);
  tip.style.left = `${x}px`; tip.style.top = `${y}px`;
}
const hideTip = () => tip?.classList.add('hidden');

function bindTips(svg) {
  svg.querySelectorAll('[data-tip]').forEach(el => {
    el.addEventListener('mousemove', e => showTip(e, el.dataset.tip));
    el.addEventListener('mouseleave', hideTip);
    el.addEventListener('click', e => showTip(e, el.dataset.tip));
  });
}

const fmtHour = h => new Date(2000, 0, 1, h).toLocaleTimeString(locale(), { hour: 'numeric' });
const fmtMin = m => m >= 60 ? t('hoursMin', { h: Math.floor(m / 60), m: m % 60 }) : `${m} ${t('minutes')}`;

function niceMax(v) {
  if (v <= 30) return 30;
  if (v <= 60) return 60;
  const step = v <= 240 ? 60 : 120;
  return Math.ceil(v / step) * step;
}

// ─── 1. Minutes per day (vertical bars) ───
function renderDaily(days) {
  const box = $('chart-daily');
  const W = Math.max(280, box.clientWidth), H = 220, padL = 40, padB = 28, padT = 12;
  const names = dayNamesShort();
  const data = days.map(d => ({ d, min: minutesInDays([d]) }));
  const max = niceMax(Math.max(...data.map(x => x.min), 1));
  const plotW = W - padL - 8, plotH = H - padB - padT;
  const slot = plotW / 7, bw = Math.min(36, slot * 0.6);
  const y = v => padT + plotH - (v / max) * plotH;
  const ticks = [0, max / 2, max];
  const today = todayISO();
  let svg = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(t('chartDaily'))}">`;
  ticks.forEach(v => {
    svg += `<line x1="${padL}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" class="grid"/>`;
    svg += `<text x="${padL - 6}" y="${y(v) + 4}" class="axis" text-anchor="end">${Math.round(v)}</text>`;
  });
  data.forEach((x, i) => {
    const cx = padL + slot * i + slot / 2;
    const h = Math.max(0, plotH - (y(x.min) - padT));
    const dow = parseISODate(x.d).getDay();
    const label = `${names[dow]} ${parseISODate(x.d).getDate()}`;
    if (h > 0) svg += `<path d="${roundedTop(cx - bw / 2, y(x.min), bw, h, 4)}" class="bar ${x.d === today ? 'bar-today' : ''}"/>`;
    svg += `<rect x="${cx - slot / 2}" y="${padT}" width="${slot}" height="${plotH}" fill="transparent" data-tip="<b>${esc(label)}</b><br>${fmtMin(x.min)}"/>`;
    svg += `<text x="${cx}" y="${H - 8}" class="axis ${x.d === today ? 'axis-strong' : ''}" text-anchor="middle">${esc(label)}</text>`;
  });
  svg += '</svg>';
  box.innerHTML = svg;
  bindTips(box.querySelector('svg'));
  $('daily-table').innerHTML = `<table class="mini-table"><tbody>${data.map(x => `<tr><td>${esc(parseISODate(x.d).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'short' }))}</td><td>${fmtMin(x.min)}</td></tr>`).join('')}</tbody></table>`;
  return data;
}

function roundedTop(x, y, w, h, r) {
  r = Math.min(r, w / 2, h);
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

// ─── 2. Minutes by subject (horizontal bars) ───
function renderSubjects(days) {
  const box = $('chart-subjects');
  const rows = store.categories.map(c => ({ name: c.name, color: c.color || '#7c3aed', min: minutesInDays(days, c.id) }));
  const other = minutesInDays(days, null);
  if (other > 0) rows.push({ name: t('other'), color: '#64748b', min: other });
  const shown = rows.filter(r => r.min > 0).sort((a, b) => b.min - a.min);
  if (!shown.length) { box.innerHTML = `<p class="chart-empty">${t('noData')}</p>`; return; }
  const max = Math.max(...shown.map(r => r.min));
  box.innerHTML = shown.map(r => `
    <div class="hbar-row" data-tip="<b>${esc(r.name)}</b><br>${fmtMin(r.min)}">
      <span class="hbar-label"><span class="cat-dot" style="background:${r.color}"></span>${esc(r.name)}</span>
      <span class="hbar-track"><span class="hbar-fill" style="width:${(r.min / max) * 100}%;background:${r.color}"></span></span>
      <span class="hbar-val">${fmtMin(r.min)}</span>
    </div>`).join('');
  bindTips(box);
}

// ─── 3. Minutes by hour of day (last 30 days) ───
function renderHours() {
  const box = $('chart-hours');
  const from = addDays(todayISO(), -29);
  const byHour = Array(24).fill(0);
  store.sessions.filter(s => s.dateKey >= from && s.kind !== 'manual').forEach(s => { byHour[Number(s.hour) || 0] += Number(s.minutes) || 0; });
  const total = byHour.reduce((a, b) => a + b, 0);
  if (!total) { box.innerHTML = `<p class="chart-empty">${t('noData')}</p>`; $('best-hour-text').textContent = ''; return null; }
  const peak = byHour.indexOf(Math.max(...byHour));
  const W = Math.max(280, box.clientWidth), H = 170, padL = 36, padB = 24, padT = 10;
  const max = niceMax(Math.max(...byHour));
  const plotW = W - padL - 8, plotH = H - padB - padT, slot = plotW / 24, bw = Math.max(3, slot - 2);
  const y = v => padT + plotH - (v / max) * plotH;
  let svg = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(t('chartHours'))}">`;
  [0, max].forEach(v => {
    svg += `<line x1="${padL}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" class="grid"/>`;
    svg += `<text x="${padL - 6}" y="${y(v) + 4}" class="axis" text-anchor="end">${v}</text>`;
  });
  byHour.forEach((m, h) => {
    const x = padL + slot * h + (slot - bw) / 2;
    const bh = plotH - (y(m) - padT);
    if (bh > 0) svg += `<path d="${roundedTop(x, y(m), bw, bh, Math.min(4, bw / 2))}" class="bar ${h === peak ? 'bar-today' : 'bar-muted'}"/>`;
    svg += `<rect x="${padL + slot * h}" y="${padT}" width="${slot}" height="${plotH}" fill="transparent" data-tip="<b>${esc(fmtHour(h))}</b><br>${fmtMin(m)}"/>`;
    if (h % 3 === 0) svg += `<text x="${padL + slot * h + slot / 2}" y="${H - 6}" class="axis" text-anchor="middle">${esc(fmtHour(h))}</text>`;
  });
  svg += '</svg>';
  box.innerHTML = svg;
  bindTips(box.querySelector('svg'));
  $('best-hour-text').textContent = t('bestHourText', { h: fmtHour(peak) });
  return peak;
}

// ─── 4. Heatmap ───
function renderHeatmap() {
  const box = $('chart-heatmap');
  const weeks = settings.stats.heatmapWeeks;
  $('heatmap-title').textContent = t('chartHeatmap', { n: weeks });
  const today = todayISO();
  const first = toISODate(startOfWeek(addDays(today, -(weeks - 1) * 7)));
  const byDay = {};
  store.sessions.forEach(s => { byDay[s.dateKey] = (byDay[s.dateKey] || 0) + (Number(s.minutes) || 0); });
  const goal = Math.max(30, settings.pomodoro.dailyGoalHours * 60);
  const level = m => m <= 0 ? 0 : m < goal * 0.25 ? 1 : m < goal * 0.5 ? 2 : m < goal ? 3 : 4;
  const cell = Math.max(9, Math.min(20, Math.floor((box.clientWidth - 30) / weeks) - 2)), gap = 2;
  const names = dayNamesShort();
  const W = 30 + weeks * (cell + gap), H = 18 + 7 * (cell + gap);
  let svg = `<svg width="${W}" height="${H}" role="img" aria-label="${esc($('heatmap-title').textContent)}">`;
  for (let r = 0; r < 7; r += 2) {
    const dow = (settings.weekStart + r) % 7;
    svg += `<text x="0" y="${18 + r * (cell + gap) + cell - 2}" class="axis">${esc(names[dow])}</text>`;
  }
  let lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    const colStart = addDays(first, w * 7);
    const m = parseISODate(colStart).getMonth();
    if (m !== lastMonth) {
      lastMonth = m;
      if (w < weeks - 2) svg += `<text x="${30 + w * (cell + gap)}" y="10" class="axis">${esc(parseISODate(colStart).toLocaleDateString(locale(), { month: 'short' }))}</text>`;
    }
    for (let r = 0; r < 7; r++) {
      const d = addDays(colStart, r);
      if (d > today) continue;
      const min = byDay[d] || 0;
      const label = parseISODate(d).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
      svg += `<rect x="${30 + w * (cell + gap)}" y="${18 + r * (cell + gap)}" width="${cell}" height="${cell}" rx="2" class="heat heat-${level(min)}" data-tip="<b>${esc(label)}</b><br>${fmtMin(min)}"/>`;
    }
  }
  svg += '</svg>';
  box.innerHTML = svg;
  bindTips(box.querySelector('svg'));
}

export function renderStatsTab() {
  if (!$('chart-daily') || !$('tab-stats-panel').classList.contains('active')) return;
  const days = weekDays(weekOffset);
  const s = parseISODate(days[0]), e = parseISODate(days[6]);
  $('stats-range').textContent = `${s.toLocaleDateString(locale(), { month: 'short', day: 'numeric' })} – ${e.toLocaleDateString(locale(), { month: 'short', day: 'numeric', year: 'numeric' })}`;

  const data = renderDaily(days);
  renderSubjects(days);
  const peak = renderHours();
  renderHeatmap();

  const totalMin = data.reduce((a, x) => a + x.min, 0);
  const daysSoFar = weekOffset === 0 ? Math.max(1, days.filter(d => d <= todayISO()).length) : 7;
  const sessions = store.sessions.filter(x => days.includes(x.dateKey) && x.kind === 'focus').length;
  $('st-hours').textContent = (totalMin / 60).toFixed(1);
  $('st-avg').textContent = fmtMin(Math.round(totalMin / daysSoFar));
  $('st-sessions').textContent = sessions;
  $('st-best').textContent = peak === null ? '—' : fmtHour(peak);
}

let ready = false;
export function initStats() {
  if (ready) return;
  ready = true;
  $('stats-prev').addEventListener('click', () => { weekOffset--; renderStatsTab(); });
  $('stats-next').addEventListener('click', () => { if (weekOffset < 0) { weekOffset++; renderStatsTab(); } });
  ['sessions', 'categories', 'settings', 'lang'].forEach(evt => on(evt, renderStatsTab));
  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(renderStatsTab, 150); });
  document.addEventListener('scroll', hideTip, { passive: true });
}
