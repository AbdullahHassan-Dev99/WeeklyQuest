// ─── study.js ─────────────────────────────────────────
// Focus timer (Pomodoro), exams + countdown, subject weekly targets,
// streak with freezes, and the derived stats saved on the user profile.
import { db } from './firebase-config.js';
import {
  doc, collection, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, query, where, increment, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { store, on, emit, lsGet, lsSet, saved } from './store.js';
import { settings, saveSettings } from './settings.js';
import { t, locale, getLang, clock } from './i18n.js';
import { toISODate, todayISO, parseISODate, addDays, daysUntil, startOfWeek, weekDays } from './dates.js';
import { notify, beep } from './notify.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
const PRIOS = ['low', 'medium', 'high', 'critical'];

store.exams = [];
store.sessions = [];
let unsubs = [];
let toast = () => {};

// ══════════════════════════════════════════════════════
//  DATA
// ══════════════════════════════════════════════════════
export function startStudyData(showToast) {
  toast = showToast;
  stopStudyData();
  const uid = store.user.uid;
  unsubs.push(onSnapshot(collection(db, 'users', uid, 'exams'), snap => {
    store.exams = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    emit('exams');
  }, err => console.error('exams', err.code || err)));

  // ~13 months of sessions is enough for the 52-week heatmap and streaks
  const cutoff = addDays(todayISO(), -400);
  unsubs.push(onSnapshot(query(collection(db, 'users', uid, 'sessions'), where('dateKey', '>=', cutoff)), snap => {
    store.sessions = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    store.sessionsReady = true;
    emit('sessions');
  }, err => console.error('sessions', err.code || err)));
}

export function stopStudyData() {
  unsubs.forEach(u => u());
  unsubs = [];
  store.exams = [];
  store.sessions = [];
  store.sessionsReady = false;
  lastSaved = '';
}

export function minutesOn(iso, subjectId) {
  return store.sessions
    .filter(s => s.dateKey === iso && (subjectId === undefined || (s.subjectId || null) === subjectId))
    .reduce((a, s) => a + (Number(s.minutes) || 0), 0);
}

export function minutesInDays(days, subjectId) {
  const set = new Set(days);
  return store.sessions
    .filter(s => set.has(s.dateKey) && (subjectId === undefined || (s.subjectId || null) === subjectId))
    .reduce((a, s) => a + (Number(s.minutes) || 0), 0);
}

/** Nearest upcoming exam for a subject (today counts). */
export function nextExamFor(subjectId) {
  if (!subjectId) return null;
  return store.exams.find(e => e.subjectId === subjectId && daysUntil(e.date) >= 0) || null;
}

/** Effective priority of a task once an upcoming exam is taken into account. */
export function examBoost(task) {
  const exam = nextExamFor(task.categoryId);
  const base = task.priority || 'medium';
  if (!exam) return { priority: base, boosted: false, exam: null, days: null };
  const days = daysUntil(exam.date);
  let priority = base;
  if (settings.exams.boostEnabled && !task.done) {
    if (days <= settings.exams.criticalDays) priority = 'critical';
    else if (days <= settings.exams.boostDays) priority = PRIOS[Math.min(3, PRIOS.indexOf(base) + 1)];
  }
  return { priority, boosted: priority !== base, exam, days };
}

// ══════════════════════════════════════════════════════
//  STREAK & DERIVED STATS
// ══════════════════════════════════════════════════════
export function computeStreak() {
  const { minTasks, minMinutes, freezesPerWeek } = settings.streak;
  const doneByDay = {}, allByDay = {};
  for (const tk of store.tasks) {
    const k = toISODate(tk.dateKey); if (!k) continue;
    allByDay[k] = (allByDay[k] || 0) + 1;
    if (tk.done) doneByDay[k] = (doneByDay[k] || 0) + 1;
  }
  const minByDay = {};
  for (const s of store.sessions) minByDay[s.dateKey] = (minByDay[s.dateKey] || 0) + (Number(s.minutes) || 0);

  const qualifies = iso => (minTasks > 0 && (doneByDay[iso] || 0) >= minTasks) || (minMinutes > 0 && (minByDay[iso] || 0) >= minMinutes);
  const today = todayISO();
  const active = Object.keys(doneByDay).concat(Object.keys(minByDay)).filter(k => k <= today).sort();
  const perfectDays = Object.keys(allByDay).filter(k => k <= today && doneByDay[k] === allByDay[k]).length;

  let running = 0, best = 0;
  const used = {};
  const thisWeek = toISODate(startOfWeek(today));
  if (active.length) {
    let d = active[0] < addDays(today, -730) ? addDays(today, -730) : active[0];
    for (; d <= today; d = addDays(d, 1)) {
      if (qualifies(d)) { running++; best = Math.max(best, running); continue; }
      if (d === today) break; // today is still in progress
      const wk = toISODate(startOfWeek(d));
      if (running > 0 && (used[wk] || 0) < freezesPerWeek) { used[wk] = (used[wk] || 0) + 1; continue; }
      running = 0;
    }
  }
  return {
    streak: running, best, perfectDays,
    todayCounts: qualifies(today),
    freezesLeft: Math.max(0, freezesPerWeek - (used[thisWeek] || 0)),
  };
}

let lastSaved = '';
function saveDerived() {
  // Wait for both lists: counting with half of the data would save a streak that is too short
  if (!store.user || !store.profile || !store.tasksReady || !store.sessionsReady) return;
  const s = computeStreak();
  const payload = { streak: s.streak, bestStreak: Math.max(s.best, store.profile.bestStreak || 0), perfectDays: s.perfectDays };
  const key = JSON.stringify(payload);
  if (key === lastSaved) return;
  lastSaved = key;
  if (payload.streak === store.profile.streak && payload.bestStreak === store.profile.bestStreak && payload.perfectDays === store.profile.perfectDays) return;
  store.profile = { ...store.profile, ...payload };
  updateDoc(doc(db, 'users', store.user.uid), payload).catch(e => console.error('derived', e));
  emit('profile');
}

// ══════════════════════════════════════════════════════
//  FOCUS TIMER
// ══════════════════════════════════════════════════════
const TIMER_KEY = 'wq_timer';
const LATE_MS = 3 * 60 * 1000;
let timer = loadTimer();
let tickHandle = null;

function loadTimer() {
  try {
    const s = JSON.parse(lsGet(TIMER_KEY) || 'null');
    if (s && s.mode) return s;
  } catch (e) {}
  return freshTimer();
}
function persist() { timer.v = (timer.v || 0) + 1; timer.uid = store.user?.uid || timer.uid || ''; lsSet(TIMER_KEY, JSON.stringify(timer)); }

// The timer lives in localStorage, shared by every open tab of the app.
// Pick up changes another tab made so only one tab finishes a session.
function syncFromStorage() {
  try {
    const s = JSON.parse(lsGet(TIMER_KEY) || 'null');
    if (s && s.mode && (s.v || 0) > (timer.v || 0)) { timer = s; return true; }
  } catch (e) {}
  return false;
}
function freshTimer() { return { mode: 'focus', status: 'idle', endsAt: 0, remainingMs: 0, durationMin: 0, cycle: 0, subjectId: '', taskId: '', startedAt: 0 }; }

const modeMinutes = mode => mode === 'focus' ? settings.pomodoro.focus : mode === 'short' ? settings.pomodoro.shortBreak : settings.pomodoro.longBreak;

function remainingMs() {
  if (timer.status === 'running') return Math.max(0, timer.endsAt - Date.now());
  if (timer.status === 'paused') return timer.remainingMs;
  return modeMinutes(timer.mode) * 60000;
}

const fmt = ms => { const s = Math.ceil(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

function setStudyingNow(active) {
  if (!store.user) return;
  const val = active && settings.partner.shareStatus
    ? { until: timer.endsAt, subject: store.categories.find(c => c.id === timer.subjectId)?.name || '' }
    : null;
  updateDoc(doc(db, 'users', store.user.uid), { studyingNow: val }).catch(() => {});
}

function startTimer() {
  if (timer.status === 'running') return;
  if (timer.status === 'idle') {
    timer.durationMin = modeMinutes(timer.mode);
    timer.remainingMs = timer.durationMin * 60000;
    timer.startedAt = Date.now();
  }
  timer.endsAt = Date.now() + timer.remainingMs;
  timer.status = 'running';
  persist();
  if (timer.mode === 'focus') setStudyingNow(true);
  renderTimer();
}

function pauseTimer() {
  if (timer.status !== 'running') return;
  timer.remainingMs = Math.max(0, timer.endsAt - Date.now());
  timer.status = 'paused';
  persist();
  if (timer.mode === 'focus') setStudyingNow(false);
  renderTimer();
}

function resetTimer() {
  const wasFocus = timer.mode === 'focus' && timer.status !== 'idle';
  timer.status = 'idle';
  timer.remainingMs = 0;
  persist();
  if (wasFocus) setStudyingNow(false);
  renderTimer();
}

function elapsedFocusMinutes() {
  if (timer.status === 'idle') return 0;
  const total = timer.durationMin * 60000;
  return Math.floor((total - remainingMs()) / 60000);
}

async function recordSession(minutes, kind, subjectId, taskId, startedAt, xp = 0) {
  if (!store.user || minutes < 1) return;
  const start = new Date(startedAt || Date.now());
  await saved(setDoc(doc(collection(db, 'users', store.user.uid, 'sessions')), {
    dateKey: toISODate(start), hour: start.getHours(), minutes, kind, xp,
    subjectId: subjectId || null, taskId: taskId || null, createdAt: serverTimestamp(),
  }));
  if (taskId) updateDoc(doc(db, 'users', store.user.uid, 'tasks', taskId), { focusMinutes: increment(minutes) }).catch(() => {});
}

async function finishMode(skipped = false) {
  syncFromStorage();
  // Another tab may already have finished this run
  if (!skipped && !(timer.status === 'running' && Date.now() >= timer.endsAt)) { renderTimer(); return; }
  const p = settings.pomodoro;
  // It ended a while ago (app closed, laptop asleep): count it, but don't ring now or start the next timer
  const late = !skipped && Date.now() - timer.endsAt > LATE_MS;
  if (timer.mode === 'focus') {
    const minutes = skipped ? elapsedFocusMinutes() : timer.durationMin;
    const { subjectId, taskId, startedAt } = timer;
    setStudyingNow(false);
    if (!skipped) {
      timer.cycle = (timer.cycle || 0) + 1;
      if (p.sound && !late) beep();
      if (settings.notifications.pomodoro && !late) notify(t('nFocusDone'), '', 'pomodoro');
    }
    const nextMode = !skipped && timer.cycle % p.longEvery === 0 ? 'long' : 'short';
    timer = { ...timer, mode: nextMode, status: 'idle', remainingMs: 0 };
    persist();
    // The break starts right away; saving the session can take a moment
    if (!skipped && !late && p.autoBreak) startTimer(); else renderTimer();
    try {
      const xp = skipped ? 0 : p.xpPerSession;
      await recordSession(minutes, 'focus', subjectId, taskId, startedAt, xp);
      if (xp > 0) {
        await store.addXP(p.xpPerSession);
        toast(t('focusDone', { xp: p.xpPerSession }), '🎯');
      }
    } catch (e) { toast(t('saveFailed', { msg: e.message }), '⚠️'); }
  } else {
    if (!skipped && !late) {
      if (p.sound) beep();
      if (settings.notifications.pomodoro) notify(t('nBreakDone'), '', 'pomodoro');
      toast(t('breakDone'), '☕');
    }
    timer = { ...timer, mode: 'focus', status: 'idle', remainingMs: 0 };
    persist();
    if (!skipped && !late && p.autoFocus) startTimer();
  }
  renderTimer();
}

let finishing = false;
function tick() {
  if (finishing) return;
  if (timer.status === 'running' && Date.now() >= timer.endsAt) {
    // Every open tab ticks; a small random delay lets the first one claim the finish
    finishing = true;
    setTimeout(() => finishMode(false).finally(() => { finishing = false; }), Math.floor(Math.random() * 200));
    return;
  }
  renderTimerTime();
}

// Actions for the assistant
store.study = {
  start(task = null, subjectId = '') {
    if (task) { startFocusForTask(task); return 'started'; }
    if (timer.mode === 'focus' && timer.status === 'paused') { startTimer(); return 'resumed'; }
    if (timer.status === 'running' && timer.mode === 'focus') return 'running';
    timer = { ...timer, mode: 'focus', status: 'idle', subjectId: subjectId || '', taskId: '' };
    startTimer();
    return 'started';
  },
  pause() { if (timer.status !== 'running') return false; pauseTimer(); return true; },
  stop() { if (timer.status === 'idle') return false; resetTimer(); return true; },
  // End a focus session now and log the minutes so far; returns them (false if nothing was running)
  async finish() {
    if (timer.mode !== 'focus' || timer.status === 'idle') return false;
    const n = elapsedFocusMinutes();
    await finishMode(true);
    return n;
  },
  // Start a break now (ending and logging a running focus session first)
  async breakNow(long = false) {
    let saved = 0;
    if (timer.mode === 'focus' && timer.status !== 'idle') { saved = elapsedFocusMinutes(); await finishMode(true); }
    else if (timer.mode !== 'focus' && timer.status === 'paused') { startTimer(); return { min: Math.ceil(remainingMs() / 60000), saved: 0 }; }
    timer = { ...timer, mode: long ? 'long' : 'short', status: 'idle', remainingMs: 0 };
    startTimer();
    return { min: timer.durationMin, saved };
  },
  state: () => ({ ...timer, remainingMs: remainingMs() }),
  async log(min, subjectId = '') {
    const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
    await recordSession(min, 'manual', subjectId, null, Math.max(Date.now() - min * 60000, midnight.getTime()));
  },
  async addExam(payload) {
    const ref = await addDoc(collection(db, 'users', store.user.uid, 'exams'), payload);
    return ref.id;
  },
  deleteExam: id => deleteDoc(doc(db, 'users', store.user.uid, 'exams', id)),
  openExamModal: () => openExamModal(),
};

export function startFocusForTask(task) {
  if (timer.status !== 'idle' && timer.mode === 'focus') { toast(t('timerRunning'), '⏳'); return; }
  timer = { ...timer, mode: 'focus', status: 'idle', subjectId: task.categoryId || '', taskId: task.id };
  startTimer();
  toast(t('focusStarted', { name: task.name }), '🎯');
}

let titled = false;
function renderTimerTime() {
  const ms = remainingMs();
  const txt = fmt(ms);
  if ($('timer-time')) $('timer-time').textContent = txt;
  const total = (timer.status === 'idle' ? modeMinutes(timer.mode) : timer.durationMin) * 60000 || 1;
  if ($('timer-progress')) $('timer-progress').style.width = `${100 - (ms / total) * 100}%`;
  const pill = $('timer-pill');
  if (pill) {
    pill.classList.toggle('hidden', timer.status === 'idle');
    pill.classList.toggle('paused', timer.status === 'paused');
    pill.textContent = `${timer.mode === 'focus' ? '🎯' : '☕'} ${txt}`;
  }
  // Touch the tab's title only for the timer's own needs (a reminder may be flashing in it)
  if (timer.status === 'running') { document.title = `${txt} · WeeklyQuest`; titled = true; }
  else if (titled) { document.title = 'WeeklyQuest'; titled = false; }
  renderTree(ms, total);
  renderMoney();
}

// ══════════════════════════════════════════════════════
//  TREE + MONEY
//  A tree grows while you focus: seed → sprout → small → full tree.
//  Every focus minute also earns virtual dollars.
// ══════════════════════════════════════════════════════
const DOLLARS_PER_MIN = 1;
let lastTreeKey = '';

const TW = 25, TH = 22, TC = 8;
function treeSVG(p) { return svgOf(treeCells(p), TW, TH, TC); }

// ── Break scene: an apple falls from the tree and a cat comes to take it ──
const CAT_COAT = { body: '#8a5a3b', dark: '#5c3a24', light: '#b8865e' };   // one brown cat

// 12 x 8 cat facing right, cell = 4 units. b body, d dark (stripes/patches), l light (muzzle/belly), e eye, n nose, p pink ear
const CAT_ROWS = [
  '.........d.d',
  '........dbdb',
  'd.......bebe',
  'b..bbbbbbbbn',
  'b.bbdbbdbbl.',
  '.bbbbbbbbll.',
  '..bbbbbbbb..',
];
const CAT_LEGS = [
  ['..b.b..b.b..', '..d.d..d.d..'],      // frame A
  ['...b.b..b.b.', '...d.d..d.d.'],      // frame B
];
function catRects(rows, coat, y0) {
  const map = { b: coat.body, d: coat.dark, l: coat.light, e: '#111', n: '#e06b7a', p: '#e06b7a' };
  let out = '';
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (map[ch]) out += `<rect x="${x * 4}" y="${(y0 + y) * 4}" width="4" height="4" fill="${map[ch]}"/>`;
  }));
  return out;
}

const APPLE_PX = '<rect x="0" y="2" width="8" height="6" fill="#e05068"/><rect x="2" y="0" width="2" height="2" fill="#5d3a1a"/><rect x="4" y="0" width="3" height="2" fill="#38b764"/>';
// Sitting poses, facing right (12 x 8, same baseline as the walking pose).
// Eating: the head dips down to the apple (eyes closed, happy) and back up, chewing.
const CAT_SIT_UP = [
  '........d.d.',
  '.......dbdb.',
  '.......bebe.',
  '......bbbbbn',
  '.d....bbbbl.',
  'b....bbdbbl.',
  'b...bbbbbbb.',
  '.bbbbbbbbbb.',
];
const CAT_SIT_DOWN = [
  '............',
  '.........d.d',
  '........dbdb',
  '........bdbd',
  '.d....bbbbbn',
  'b....bbdbbl.',
  'b...bbbbbbb.',
  '.bbbbbbbbbb.',
];
// Apple being eaten, in bites (8 x 8 units)
const APPLE_BITES = [
  '<rect x="0" y="2" width="8" height="6" fill="#e05068"/><rect x="2" y="0" width="2" height="2" fill="#5d3a1a"/><rect x="4" y="0" width="3" height="2" fill="#38b764"/>',
  '<rect x="0" y="2" width="6" height="6" fill="#e05068"/><rect x="6" y="4" width="2" height="4" fill="#e05068"/><rect x="6" y="3" width="1" height="1" fill="#f4e3b5"/><rect x="2" y="0" width="2" height="2" fill="#5d3a1a"/>',
  '<rect x="0" y="2" width="4" height="6" fill="#e05068"/><rect x="4" y="3" width="2" height="4" fill="#f4e3b5"/><rect x="2" y="0" width="2" height="2" fill="#5d3a1a"/>',
  '<rect x="2" y="2" width="2" height="6" fill="#f4e3b5"/><rect x="1" y="7" width="4" height="1" fill="#f4e3b5"/><rect x="2" y="0" width="2" height="2" fill="#5d3a1a"/>',
];
function catSpriteInner(coat) {
  return `<g class="cat-walk">${catRects(CAT_ROWS, coat, 0)}
      <g class="leg-a">${catRects(CAT_LEGS[0], coat, 7)}</g>
      <g class="leg-b">${catRects(CAT_LEGS[1], coat, 7)}</g>
    </g>
    <g class="cat-sit">
      <g class="sit-up">${catRects(CAT_SIT_UP, coat, 0)}</g>
      <g class="sit-down">${catRects(CAT_SIT_DOWN, coat, 0)}</g>
    </g>
    <g class="cat-mouth-apple"><g transform="translate(44, 16) scale(0.75)">${APPLE_PX}</g></g>
    <g class="cat-eat-apple" transform="translate(48, 24)">
      ${APPLE_BITES.map((b, i) => `<g class="bite bite-${i}">${b}</g>`).join('')}
      <rect class="crumb crumb-1" x="2" y="-3" width="1" height="1" fill="#e05068"/>
      <rect class="crumb crumb-2" x="7" y="-2" width="1" height="1" fill="#f4e3b5"/>
    </g>`;
}

// Canopy of the full-grown tree (matches treeCells(1)): centre and radius in cells
const CANOPY = { cx: 12.5, cy: 4.625, r: 7.5 };

/** N apple spots spread over the canopy (golden-angle spiral), lowest first so they fall bottom-up. */
function appleSpots(n) {
  const spots = [], used = new Set();
  const R = CANOPY.r - 1.6;
  for (let i = 0; i < n; i++) {
    const ang = i * 2.39996, rad = R * Math.sqrt((i + 0.5) / n);
    let x = Math.round(CANOPY.cx + rad * Math.cos(ang) - 0.5), y = Math.round(CANOPY.cy + rad * Math.sin(ang) * 0.9);
    for (let k = 0; used.has(`${x},${y}`) && k < 8; k++) x += (k % 2 ? -k : k);   // nudge off a taken cell
    used.add(`${x},${y}`);
    spots.push({ x: x * TC, y: y * TC });
  }
  return spots.sort((p, q) => q.y - p.y || p.x - q.x);
}

function breakSceneSVG(coat, n) {
  const cells = treeCells(1).filter(([, , c]) => c !== '#e05068');            // tree without its default fruit
  const tree = cells.map(([x, y, c]) => `<rect x="${x * TC}" y="${y * TC}" width="${TC}" height="${TC}" fill="${c}"/>`).join('');
  const spots = appleSpots(n);
  return `<svg viewBox="0 0 ${TW * TC} ${TH * TC}" width="100%" height="100%" shape-rendering="crispEdges" role="img" class="break-scene">
    ${tree}
    ${spots.map((p, i) => `<g class="t-apple" data-i="${i}" transform="translate(${p.x} ${p.y})">${APPLE_PX}</g>`).join('')}
    <g class="brk-apple" style="display:none">${APPLE_PX}</g>
    <g class="brk-cat">
      <g class="brk-cat-flip"><g class="brk-cat-sprite">${catSpriteInner(coat)}</g></g>
    </g>
  </svg>`;
}

// ── Break scene motion ──
// The break shows one apple per minute of break. One falls at the start of every
// break minute (the first as soon as the timer starts); the cat walks over, carries
// it aside, sits and eats it, then paces again. Everything is computed from the
// break's elapsed time, so pausing the timer pauses the scene.
const PACE_MIN = 8, PACE_MAX = 148, PACE_SPEED = 0.035, WALK_SPEED = 0.06, GROUND_Y = 144, CAT_Y = 128, MOUTH = 44;
const EAT_MS = 6000;
let brkRaf = 0, brkScene = null;

/** Position + facing on a back-and-forth walk starting at x0 going in dir (1 right / -1 left). */
function paceAt(x0, dir, t) {
  const span = PACE_MAX - PACE_MIN;
  let u = (dir > 0 ? x0 - PACE_MIN : 2 * span - (x0 - PACE_MIN)) + t * PACE_SPEED;   // unfold to a 2*span cycle
  u = ((u % (2 * span)) + 2 * span) % (2 * span);
  return u <= span ? { x: PACE_MIN + u, dir: 1 } : { x: PACE_MAX - (u - span), dir: -1 };
}

/** Plan for the apple that falls at the start of minute k: where it lands and when the cat does what. */
function eventPlan(k, spot, catAtStart) {
  const ax = spot.x, stop = Math.max(0, Math.min(PACE_MAX + 4, ax - MOUTH));
  const tFall = 600, tLand = 1600;
  const tArrive = tLand + Math.abs(stop - catAtStart.x) / WALK_SPEED;
  const tPick = tArrive + 500;
  const tSit = tPick + Math.abs(stop - 2) / WALK_SPEED;
  const tStand = tSit + EAT_MS;
  return { ax, ay: spot.y, stop, tFall, tLand, tArrive, tPick, tSit, tStand };
}

function sceneState(e, n, spots) {
  // Cat before any event / when idle: just pacing
  if (e == null) return { cat: paceAt(PACE_MIN, 1, performance.now()), fallen: 0 };
  const k = Math.min(Math.floor(e / 60000), n);
  // Where the cat is when event k starts: replay previous events quickly (each ends pacing from x=2 going right)
  let catPos = { x: PACE_MIN, dir: 1 };
  if (k > 0) {
    const prevPlan = eventPlan(k - 1, spots[k - 1], prevCatStart(k - 1, spots));
    catPos = paceAt(2, 1, 60000 - prevPlan.tStand);
  }
  if (k >= n) {                       // all apples eaten: pace
    const lastPlan = n ? eventPlan(n - 1, spots[n - 1], prevCatStart(n - 1, spots)) : null;
    return { cat: lastPlan ? paceAt(2, 1, e - (n - 1) * 60000 - lastPlan.tStand) : paceAt(PACE_MIN, 1, e), fallen: n };
  }
  const lt = e - k * 60000, pl = eventPlan(k, spots[k], catPos);
  const st = { fallen: k, plan: pl, lt };
  // falling apple
  if (lt < pl.tFall) st.apple = { x: pl.ax + [0, 1, -1, 1, 0][Math.floor(lt / 120) % 5], y: pl.ay, onTree: true };
  else if (lt < pl.tLand) { const f = (lt - pl.tFall) / (pl.tLand - pl.tFall); st.apple = { x: pl.ax, y: pl.ay + (GROUND_Y - pl.ay) * f * f }; }
  else if (lt < pl.tPick) st.apple = { x: pl.ax, y: GROUND_Y - (lt < pl.tLand + 250 ? 4 : 0) };
  // cat
  if (lt < pl.tArrive) {
    const dir = pl.stop >= catPos.x ? 1 : -1;
    const x = lt < pl.tLand ? catPos.x : catPos.x + dir * Math.min(Math.abs(pl.stop - catPos.x), (lt - pl.tLand) * WALK_SPEED);
    st.cat = { x, dir: lt < pl.tLand ? catPos.dir : dir };
  } else if (lt < pl.tPick) st.cat = { x: pl.stop, dir: 1 };
  else if (lt < pl.tSit) st.cat = { x: pl.stop - Math.min(pl.stop - 2, (lt - pl.tPick) * WALK_SPEED), dir: -1, carrying: true };
  else if (lt < pl.tStand) st.cat = { x: 2, dir: -1, sitting: true, bite: Math.min(3, Math.floor((lt - pl.tSit) / (EAT_MS / 4))) };
  else st.cat = paceAt(2, 1, lt - pl.tStand);
  return st;
}
function prevCatStart(k, spots) {
  if (k <= 0) return { x: PACE_MIN, dir: 1 };
  const pl = eventPlan(k - 1, spots[k - 1], prevCatStart(k - 1, spots));
  return paceAt(2, 1, 60000 - pl.tStand);
}

function drawBreakFrame() {
  brkRaf = 0;
  const stage = $('tree-stage');
  const svg = stage?.querySelector('.break-scene');
  if (!svg || timer.mode === 'focus') return;
  if (stage.offsetParent === null) return;       // Study page not on screen: opening it draws the scene again
  const n = brkScene.n, spots = brkScene.spots;
  const e = timer.status === 'idle' ? null : Math.max(0, timer.durationMin * 60000 - remainingMs());
  const st = sceneState(e, n, spots);
  // apples still on the tree (the one in play is drawn separately)
  svg.querySelectorAll('.t-apple').forEach(el => {
    const i = Number(el.dataset.i);
    el.style.display = i < st.fallen || (st.plan && i === st.fallen) ? 'none' : '';
  });
  const fa = svg.querySelector('.brk-apple');
  if (st.apple) { fa.style.display = ''; fa.setAttribute('transform', `translate(${st.apple.x} ${st.apple.y})`); } else fa.style.display = 'none';
  // cat
  const c = st.cat;
  svg.querySelector('.brk-cat').setAttribute('transform', `translate(${c.x.toFixed(1)} ${CAT_Y})`);
  svg.querySelector('.brk-cat-flip').setAttribute('transform', c.dir < 0 ? 'translate(48 0) scale(-1 1)' : '');
  svg.querySelector('.cat-walk').style.opacity = c.sitting ? 0 : 1;
  svg.querySelector('.cat-sit').style.opacity = c.sitting ? 1 : 0;
  svg.querySelector('.cat-mouth-apple').style.opacity = c.carrying ? 1 : 0;
  svg.querySelector('.cat-eat-apple').style.opacity = c.sitting ? 1 : 0;
  svg.querySelectorAll('.bite').forEach((b, i) => { b.style.opacity = c.sitting && i === c.bite ? 1 : 0; });
  svg.classList.toggle('is-sitting', !!c.sitting);
  svg.classList.toggle('is-still', timer.status === 'paused');
  if (timer.status !== 'paused') brkRaf = requestAnimationFrame(drawBreakFrame);
}
function startBreakLoop() { if (!brkRaf) brkRaf = requestAnimationFrame(drawBreakFrame); }
function stopBreakLoop() { if (brkRaf) cancelAnimationFrame(brkRaf); brkRaf = 0; }

function treeCells(p) {
  // p: 0..1 growth of the current focus session. Drawn as pixel art on a
  // 25 x 22 grid (each cell 8px) so it matches the retro look.
  const g = Math.max(0, Math.min(1, p));
  const W = 25, H = 22, C = 8, cx = 12, ground = 19;
  const cells = [];
  const put = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) cells.push([x, y, c]); };
  const SOIL = '#6b4f2a', SOIL2 = '#8a6a3a', BARK = '#8b5a2b', BARK2 = '#5d3a1a';
  const LEAF = '#38b764', LEAF2 = '#a7f070', LEAF3 = '#257179', FRUIT = '#e05068';

  for (let x = cx - 6; x <= cx + 6; x++) put(x, ground + 1, SOIL);
  for (let x = cx - 4; x <= cx + 4; x++) put(x, ground, (x % 2) ? SOIL2 : SOIL);
  for (let x = cx - 7; x <= cx + 7; x++) put(x, ground + 2, SOIL2);

  if (g < 0.08) {                      // seed
    put(cx, ground - 1, BARK); put(cx + 1, ground - 1, BARK2);
    return cells;
  }
  const trunkH = Math.round(2 + 9 * Math.min(1, (g - 0.08) / 0.62));
  const thick = g > 0.55 ? 2 : 1;
  for (let i = 1; i <= trunkH; i++) {
    put(cx, ground - i, BARK);
    if (thick > 1) put(cx + 1, ground - i, BARK2);
  }
  const top = ground - trunkH;
  if (g < 0.22) {                      // sprout
    put(cx - 1, top, LEAF); put(cx - 2, top - 1, LEAF2);
    put(cx + 1, top, LEAF); put(cx + 2, top - 1, LEAF2);
    return cells;
  }
  const r = 1.5 + 6 * Math.min(1, (g - 0.22) / 0.7);
  const ccx = cx + (thick > 1 ? 0.5 : 0), ccy = top - r * 0.45;
  for (let y = Math.floor(ccy - r); y <= Math.ceil(ccy + r); y++) {
    for (let x = Math.floor(ccx - r); x <= Math.ceil(ccx + r); x++) {
      const d = Math.hypot(x - ccx, (y - ccy) * 1.1);
      if (d > r) continue;
      const light = (x - ccx) + (y - ccy) < -r * 0.3;
      put(x, y, d > r - 1 ? LEAF3 : light ? LEAF2 : LEAF);
    }
  }
  if (g >= 1) {
    [[-3, 0], [2, -2], [0, 2], [-1, -3], [4, 1]].forEach(([dx, dy]) => put(Math.round(ccx + dx), Math.round(ccy + dy), FRUIT));
  }
  return cells;
}

function svgOf(cells, W, H, C) {
  return `<svg viewBox="0 0 ${W * C} ${H * C}" width="100%" height="100%" shape-rendering="crispEdges" role="img">${
    cells.map(([x, y, c]) => `<rect x="${x * C}" y="${y * C}" width="${C}" height="${C}" fill="${c}"/>`).join('')}</svg>`;
}

function treeProgress(msLeft, total) {
  if (timer.mode !== 'focus' || timer.status === 'idle') return 0;
  return 1 - msLeft / total;
}

function renderTree(msLeft, total) {
  const stage = $('tree-stage');
  if (!stage) return;
  const p = treeProgress(msLeft, total);
  const pct = Math.floor(p * 100);
  const key = `${timer.mode}|${timer.status}|${pct}|${getLang()}`;
  if (key === lastTreeKey) return;
  lastTreeKey = key;
  const isBreak = timer.mode !== 'focus';
  if (isBreak) {
    // One apple per minute of break; redraw the tree only when the break (or its length) changes
    const n = Math.max(1, Math.min(40, Math.round(timer.status === 'idle' ? modeMinutes(timer.mode) : timer.durationMin)));
    const sceneKey = `${timer.mode}|${n}`;
    if (stage.dataset.scene !== sceneKey) {
      stage.dataset.scene = sceneKey;
      brkScene = { n, spots: appleSpots(n) };
      stage.innerHTML = breakSceneSVG(CAT_COAT, n);
    }
    stopBreakLoop();
    drawBreakFrame();
  } else {
    stopBreakLoop();
    stage.dataset.scene = '';
    stage.innerHTML = treeSVG(p);
  }
  stage.classList.toggle('resting', false);
  $('tree-caption').textContent = isBreak ? t('treeBreak')
    : timer.status === 'idle' ? t('treeSeed')
    : pct >= 100 ? t('treeDone') : t('treeGrowing', { pct });
}

function liveFocusMinutes() {
  return timer.mode === 'focus' && timer.status !== 'idle' ? elapsedFocusMinutes() : 0;
}
const focusMinutes = list => list.filter(s => s.kind === 'focus').reduce((a, s) => a + (Number(s.minutes) || 0), 0);
const money = n => n.toLocaleString('en-US');

function renderMoney() {
  if (!$('wallet-total')) return;
  const live = liveFocusMinutes();
  const today = todayISO();
  const todayAmt = (focusMinutes(store.sessions.filter(s => s.dateKey === today)) + live) * DOLLARS_PER_MIN;
  const total = (focusMinutes(store.sessions) + live) * DOLLARS_PER_MIN;
  $('wallet-total').textContent = money(total);
  $('wallet-chip').title = t('walletTitle', { rate: DOLLARS_PER_MIN });
  $('today-money').textContent = t('moneyToday', { amt: money(todayAmt) });
}

function renderForest() {
  const box = $('forest');
  if (!box) return;
  const today = todayISO();
  const n = store.sessions.filter(s => s.dateKey === today && s.kind === 'focus' && (Number(s.xp) || 0) > 0).length;
  box.innerHTML = n ? `<span class="forest-label">${esc(t('forestToday', { n }))}</span><span class="forest-trees">${'🌳'.repeat(Math.min(n, 12))}${n > 12 ? ` +${n - 12}` : ''}</span>` : '';
}

function fillTimerSelects() {
  const taskSel = $('timer-task');
  if (!taskSel) return;
  const today = todayISO();
  // Study tasks first, then the rest of today's tasks. The task the timer is on
  // is always listed, even if it belongs to another day.
  const tasks = store.tasks.filter(tk => tk.id === timer.taskId || (toISODate(tk.dateKey) === today && !tk.done))
    .sort((a, b) => (b.study ? 1 : 0) - (a.study ? 1 : 0));
  taskSel.innerHTML = `<option value="">${t('noTask')}</option>` + tasks.map(tk => `<option value="${tk.id}">${esc(tk.name)}</option>`).join('');
  taskSel.value = tasks.some(tk => tk.id === timer.taskId) ? timer.taskId : '';
}

// ── Focus length picker: 25 / 45 / 60 minutes or your own ──
const FOCUS_PRESETS = [25, 45, 60];
let customOpen = false, lengthsKey = '';
function renderFocusLengths() {
  const box = $('focus-lengths');
  if (!box) return;
  const show = timer.mode === 'focus';
  box.classList.toggle('hidden', !show);
  if (!show) return;
  const cur = Number(settings.pomodoro.focus) || 25;
  const locked = timer.status !== 'idle';
  // Drawn only when something changed, so a number being typed isn't wiped by a refresh
  const key = `${cur}|${locked}|${customOpen}|${getLang()}`;
  if (key === lengthsKey && box.childElementCount) return;
  lengthsKey = key;
  const isCustom = !FOCUS_PRESETS.includes(cur);
  box.innerHTML = FOCUS_PRESETS.map(m =>
    `<button class="focus-len ${m === cur ? 'active' : ''}" data-min="${m}" ${locked ? 'disabled' : ''}>${m} ${esc(t('minShort'))}</button>`).join('')
    + `<button class="focus-len ${isCustom ? 'active' : ''}" data-min="custom" ${locked ? 'disabled' : ''}>${isCustom ? `${cur} ${esc(t('minShort'))}` : esc(t('customLen'))}</button>`
    + (customOpen && !locked ? `<span class="focus-custom"><input type="number" min="1" max="180" class="select-field" id="focus-custom-input" value="${cur}" aria-label="${esc(t('customLen'))}" /><button class="btn btn-primary btn-sm" id="focus-custom-ok">OK</button></span>` : '');
  box.querySelectorAll('.focus-len').forEach(b => b.addEventListener('click', () => {
    if (timer.status !== 'idle') return;
    if (b.dataset.min === 'custom') { customOpen = !customOpen; renderFocusLengths(); $('focus-custom-input')?.focus(); return; }
    customOpen = false;
    setFocusLength(Number(b.dataset.min));
  }));
  const ok = () => {
    const n = Math.round(Number($('focus-custom-input').value));
    if (!n || n < 1 || n > 180) { toast(t('customLenInvalid'), '⚠️'); return; }
    customOpen = false;
    setFocusLength(n);
  };
  $('focus-custom-ok')?.addEventListener('click', ok);
  $('focus-custom-input')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
}

async function setFocusLength(min) {
  if (min === Number(settings.pomodoro.focus)) { renderTimer(); return; }
  try {
    await saveSettings({ ...settings, pomodoro: { ...settings.pomodoro, focus: min } });
    toast(t('focusLenSet', { min }), '⏱️');
  } catch (e) { toast(t('saveFailed', { msg: e.message }), '⚠️'); }
  renderTimer();
}

function renderTimer() {
  if (!$('timer-card')) return;
  const p = settings.pomodoro;
  document.querySelectorAll('.timer-mode').forEach(b => b.classList.toggle('active', b.dataset.mode === timer.mode));
  $('timer-card').dataset.mode = timer.mode;
  $('timer-start').textContent = timer.status === 'running' ? t('pause') : timer.status === 'paused' ? t('resume') : t('start');
  fillTimerSelects();
  const locked = timer.status !== 'idle';
  $('timer-task').disabled = locked;
  document.querySelectorAll('.timer-mode').forEach(b => { b.disabled = locked; });
  const inCycle = (timer.cycle || 0) % p.longEvery;
  $('timer-cycle').innerHTML = Array.from({ length: p.longEvery }, (_, i) => `<span class="cycle-dot ${i < inCycle ? 'on' : ''}"></span>`).join('')
    + `<span class="cycle-text">${t('sessionOf', { n: Math.min(inCycle + 1, p.longEvery), total: p.longEvery })}</span>`;
  const todayMin = minutesOn(todayISO());
  const goalMin = p.dailyGoalHours * 60;
  $('today-study-text').textContent = t('todayStudy', { min: todayMin, goal: p.dailyGoalHours });
  $('today-study-bar').style.width = `${goalMin ? Math.min(100, (todayMin / goalMin) * 100) : 0}%`;
  renderFocusLengths();
  renderForest();
  lastTreeKey = '';
  renderTimerTime();
  renderStudyTasks();
}

function setupTimerUI() {
  $('timer-start').addEventListener('click', () => (timer.status === 'running' ? pauseTimer() : startTimer()));
  $('timer-reset').addEventListener('click', resetTimer);
  $('timer-skip').addEventListener('click', () => finishMode(true));
  document.querySelectorAll('.timer-mode').forEach(b => b.addEventListener('click', () => {
    if (timer.status !== 'idle') return;
    timer.mode = b.dataset.mode; persist(); renderTimer();
  }));
  $('timer-task').addEventListener('change', e => {
    timer.taskId = e.target.value;
    const tk = store.tasks.find(x => x.id === timer.taskId);
    timer.subjectId = tk?.categoryId || '';
    persist();
  });
  $('timer-pill')?.addEventListener('click', () => document.querySelector('.tab-btn[data-tab="study"]')?.click());
  $('log-minutes').addEventListener('keydown', e => { if (e.key === 'Enter') $('log-btn').click(); });
  $('log-btn').addEventListener('click', async () => {
    const min = Math.round(Number($('log-minutes').value));
    if (!min || min < 1 || min > 1440) { toast(t('logInvalid'), '⚠️'); $('log-minutes').focus(); return; }
    if ($('log-btn').disabled) return;
    $('log-btn').disabled = true;
    // Count it for today even if it started before midnight
    const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
    const start = Math.max(Date.now() - min * 60000, midnight.getTime());
    try {
      await recordSession(min, 'manual', '', null, start);
      $('log-minutes').value = '';
      toast(t('loggedMin', { min }), '✍️');
    } catch (e) { toast(t('saveFailed', { msg: e.message }), '⚠️'); }
    finally { $('log-btn').disabled = false; }
  });
  window.addEventListener('storage', e => {
    if (e.key === TIMER_KEY && syncFromStorage()) renderTimer();
  });
}

// ══════════════════════════════════════════════════════
//  STREAK CARD
// ══════════════════════════════════════════════════════
function renderStreakCard() {
  const s = computeStreak();
  if ($('streak-num')) $('streak-num').innerHTML = t(s.streak === 1 ? 'streakOne' : 'streakDays', { n: s.streak }).replace(/\d+/, '<strong>$&</strong>');
  if ($('header-streak')) $('header-streak').textContent = `🔥 ${s.streak}`;
  if ($('streak-chip')) {
    const { minTasks, minMinutes } = settings.streak;
    const todayTxt = s.todayCounts ? t('todayCounted')
      : minTasks && minMinutes ? t('todayNeeds', { tasks: minTasks, min: minMinutes })
      : minTasks ? t('todayNeedsTasks', { tasks: minTasks }) : t('todayNeedsMin', { min: minMinutes });
    $('streak-chip').title = `${t('bestStreak', { n: Math.max(s.best, store.profile?.bestStreak || 0) })}\n${todayTxt}`;
    $('streak-chip').classList.toggle('ok', s.todayCounts);
  }
  if (!$('streak-best')) return;
  $('streak-best').textContent = t('bestStreak', { n: Math.max(s.best, store.profile?.bestStreak || 0) });
  $('streak-freezes').textContent = t('freezesLeft', { n: s.freezesLeft });
  $('streak-freezes').classList.toggle('hidden', settings.streak.freezesPerWeek === 0);
  const { minTasks, minMinutes } = settings.streak;
  $('streak-today').textContent = s.todayCounts ? t('todayCounted')
    : minTasks && minMinutes ? t('todayNeeds', { tasks: minTasks, min: minMinutes })
    : minTasks ? t('todayNeedsTasks', { tasks: minTasks }) : t('todayNeedsMin', { min: minMinutes });
  $('streak-today').classList.toggle('ok', s.todayCounts);
}

// ══════════════════════════════════════════════════════
//  EXAMS
// ══════════════════════════════════════════════════════
let editingExamId = null;

function renderExams() {
  const list = $('exam-list');
  if (!list) return;
  const showPast = $('show-past-exams')?.checked;
  const exams = store.exams.filter(e => showPast || daysUntil(e.date) >= 0);
  $('exams-empty').classList.toggle('hidden', exams.length > 0);
  const upcoming = store.exams.filter(e => daysUntil(e.date) >= 0).length;
  if ($('exams-count')) $('exams-count').textContent = upcoming ? upcoming : '';
  list.innerHTML = '';
  exams.forEach(e => {
    const d = daysUntil(e.date);
    const subj = store.categories.find(c => c.id === e.subjectId);
    const urgency = d < 0 ? 'past' : d <= settings.exams.criticalDays ? 'critical' : d <= settings.exams.boostDays ? 'soon' : 'later';
    const when = parseISODate(e.date).toLocaleDateString(locale(), { weekday: 'short', month: 'short', day: 'numeric' });
    const left = d < 0 ? t('examPast') : d === 0 ? t('examTodayLbl') : d === 1 ? t('dayLeft') : t('daysLeft', { n: d });
    const card = document.createElement('div');
    card.className = `exam-card ${urgency}`;
    card.innerHTML = `
      <div class="exam-count"><span class="exam-days">${d < 0 ? '✓' : d}</span><span class="exam-left">${esc(left)}</span></div>
      <div class="exam-body">
        <div class="exam-title">${esc(e.title)}</div>
        <div class="exam-meta">
          ${subj ? `<span class="table-cat-badge" style="background:${subj.color}22;color:var(--text-primary);border:1px solid ${subj.color}66"><span class="cat-dot" style="background:${subj.color}"></span>${esc(subj.name)}</span>` : ''}
          <span>📅 ${esc(when)}${e.time ? ' · ⏰ ' + esc(clock(e.time)) : ''}</span>
        </div>
        ${e.notes ? `<div class="exam-notes">${esc(e.notes)}</div>` : ''}
      </div>
      <div class="table-actions">
        <button class="task-action-btn edit-btn" title="${t('edit')}">✏️</button>
        <button class="task-action-btn delete delete-btn" title="${t('del')}">🗑️</button>
      </div>`;
    card.querySelector('.edit-btn').addEventListener('click', () => openExamModal(e));
    card.querySelector('.delete-btn').addEventListener('click', async () => {
      if (!confirm(t('confirmDeleteExam'))) return;
      try {
        await deleteDoc(doc(db, 'users', store.user.uid, 'exams', e.id));
        toast(t('examDeleted'), '🗑️');
      } catch (err) { toast(t('saveFailed', { msg: err.message }), '⚠️'); }
    });
    list.appendChild(card);
  });
}

function openExamModal(exam = null) {
  editingExamId = exam?.id || null;
  $('exam-modal-title').textContent = exam ? t('editExam') : t('newExam');
  $('exam-subject').innerHTML = `<option value="">${t('noSubject')}</option>` + store.categories.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  $('exam-title').value = exam?.title || '';
  $('exam-subject').value = exam?.subjectId || '';
  $('exam-date').value = exam?.date || '';
  $('exam-time').value = exam?.time || '';
  $('exam-notes').value = exam?.notes || '';
  $('exam-error').classList.add('hidden');
  $('exam-modal').classList.remove('hidden');
  $('exam-title').focus();
}

function setupExamUI() {
  // The exams list is no longer on the Study page; exams can still be added
  // by the assistant, and they still boost their subject's tasks.
  $('add-exam-btn')?.addEventListener('click', () => openExamModal());
  $('show-past-exams')?.addEventListener('change', renderExams);
  const close = () => $('exam-modal').classList.add('hidden');
  $('close-exam-modal').addEventListener('click', close);
  $('cancel-exam').addEventListener('click', close);
  $('save-exam').addEventListener('click', async () => {
    if ($('save-exam').disabled) return;
    const title = $('exam-title').value.trim();
    const date = toISODate($('exam-date').value);
    if (!title || !date) { $('exam-error').textContent = t('titleRequired'); $('exam-error').classList.remove('hidden'); return; }
    const payload = { title, date, subjectId: $('exam-subject').value || null, time: $('exam-time').value || null, notes: $('exam-notes').value.trim() || null };
    $('save-exam').disabled = true;
    try {
      if (editingExamId) await updateDoc(doc(db, 'users', store.user.uid, 'exams', editingExamId), payload);
      else await addDoc(collection(db, 'users', store.user.uid, 'exams'), payload);
      close();
      toast(t('examSaved'), '📝');
    } catch (e) { $('exam-error').textContent = t('saveFailed', { msg: e.message }); $('exam-error').classList.remove('hidden'); }
    finally { $('save-exam').disabled = false; }
  });
  $('exam-title').addEventListener('keydown', e => { if (e.key === 'Enter') $('save-exam').click(); });
}

// ══════════════════════════════════════════════════════
//  SUBJECT PROGRESS
// ══════════════════════════════════════════════════════
function renderSubjectProgress() {
  const box = $('subject-progress');
  if (!box) return;
  const days = weekDays(0);
  box.innerHTML = '';
  if (!store.categories.length) { box.innerHTML = `<p class="wcard-empty">${t('noSubjects')}</p>`; return; }
  store.categories.forEach(c => {
    const h = +(minutesInDays(days, c.id) / 60).toFixed(1);
    const target = Number(c.weeklyTarget) || 0;
    const pct = target ? Math.min(100, (h / target) * 100) : 0;
    const row = document.createElement('div');
    row.className = 'subj-row';
    row.innerHTML = `
      <div class="subj-head"><span class="cat-dot" style="background:${c.color}"></span><span class="subj-name">${esc(c.name)}</span>
        <span class="subj-val">${target ? t('hoursOf', { h, target }) : t('noTarget', { h })}${target && h >= target ? ' ✅' : ''}</span></div>
      <div class="xp-bar-wrap"><div class="xp-bar" style="width:${pct}%;background:${c.color}"></div></div>`;
    box.appendChild(row);
  });
}

// ══════════════════════════════════════════════════════
//  STUDY TASKS
//  Tasks marked study:true. Picked from My Tasks, or made here
//  (studyOrigin:true). Shown day by day or for the whole week.
// ══════════════════════════════════════════════════════
const RANGE_KEY = 'wq_study_range';
let studyRange = lsGet(RANGE_KEY) === 'week' ? 'week' : 'day';

const rangeDays = () => studyRange === 'week' ? weekDays(0) : [todayISO()];
const fmtDay = (iso, opts) => parseISODate(iso).toLocaleDateString(locale(), opts);

function studyTaskRow(tk, showDay) {
  const row = document.createElement('div');
  row.className = `study-task ${tk.done ? 'done' : ''}`;
  const running = timer.taskId === tk.id && timer.status !== 'idle' && timer.mode === 'focus';
  row.innerHTML = `
    <button class="table-check ${tk.done ? 'checked' : ''}" title="${esc(t(tk.done ? 'markPending' : 'complete'))}" aria-label="${esc(t(tk.done ? 'markPending' : 'complete'))}"></button>
    <div class="study-task-body">
      <span class="study-task-name" dir="auto">${esc(tk.name)}</span>
      ${tk.focusMinutes ? `<span class="study-task-meta">🎯 ${esc(t('studyMinShort', { min: Number(tk.focusMinutes) || 0 }))}</span>` : ''}
    </div>
    <div class="study-task-actions">
      ${!tk.done && toISODate(tk.dateKey) === todayISO() ? `<button class="icon-btn focus-btn ${running ? 'on' : ''}" title="${esc(t('focusOn'))}" aria-label="${esc(t('focusOn'))}">▶</button>` : ''}
      <button class="icon-btn del-btn" title="${esc(t('remove'))}" aria-label="${esc(t('remove'))}">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>
      </button>
    </div>`;
  row.querySelector('.table-check').addEventListener('click', () => store.api.toggleTask(tk));
  row.querySelector('.focus-btn')?.addEventListener('click', () => { startFocusForTask(tk); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  row.querySelector('.del-btn').addEventListener('click', async () => {
    try {
      if (tk.studyOrigin) {
        if (!confirm(t('confirmDeleteStudy'))) return;
        await store.api.deleteTask(tk.id);
      } else {
        if (!confirm(t('confirmRemoveStudy'))) return;
        await store.api.updateTask(tk.id, { study: false });
        toast(t('removedFromStudy'), '✓');
      }
    } catch (e) { toast(t('saveFailed', { msg: e.message }), '⚠️'); }
  });
  return row;
}

function renderStudyTasks() {
  const list = $('study-task-list');
  if (!list) return;
  document.querySelectorAll('#study-range .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.range === studyRange));
  const days = rangeDays();
  $('study-range-label').textContent = studyRange === 'week'
    ? t('rangeWeek', { from: fmtDay(days[0], { month: 'short', day: 'numeric' }), to: fmtDay(days[6], { month: 'short', day: 'numeric' }) })
    : t('rangeToday', { date: fmtDay(days[0], { weekday: 'long', month: 'short', day: 'numeric' }) });
  const tasks = store.tasks.filter(tk => tk.study && days.includes(toISODate(tk.dateKey)))
    .sort((a, b) => (a.done - b.done) || (a.startTime || '99').localeCompare(b.startTime || '99'));
  list.innerHTML = '';
  $('study-tasks-empty').classList.toggle('hidden', tasks.length > 0);
  if (!tasks.length) return;
  if (studyRange === 'day') { tasks.forEach(tk => list.appendChild(studyTaskRow(tk, false))); return; }
  const today = todayISO();
  days.forEach(iso => {
    const dayTasks = tasks.filter(tk => toISODate(tk.dateKey) === iso);
    if (!dayTasks.length) return;
    const head = document.createElement('div');
    head.className = `study-day-head ${iso === today ? 'is-today' : ''}`;
    head.textContent = `${fmtDay(iso, { weekday: 'long' })} ${parseISODate(iso).getDate()}`;
    list.appendChild(head);
    dayTasks.forEach(tk => list.appendChild(studyTaskRow(tk, true)));
  });
}

function closeAddMenu() {
  $('study-add-menu').classList.add('hidden');
  $('study-add-btn').setAttribute('aria-expanded', 'false');
}

function renderPickList() {
  const box = $('study-pick-list');
  const days = rangeDays();
  const tasks = store.tasks.filter(tk => !tk.study && days.includes(toISODate(tk.dateKey)))
    .sort((a, b) => toISODate(a.dateKey).localeCompare(toISODate(b.dateKey)) || (a.startTime || '99').localeCompare(b.startTime || '99'));
  box.innerHTML = tasks.length ? '' : `<p class="wcard-empty">${esc(t('pickNone'))}</p>`;
  tasks.forEach(tk => {
    const b = document.createElement('button');
    b.className = `study-pick-item ${tk.done ? 'done' : ''}`;
    b.innerHTML = `<span class="study-pick-plus">+</span><span class="study-pick-name" dir="auto">${esc(tk.name)}</span>
      <span class="study-pick-meta">${studyRange === 'week' ? esc(fmtDay(toISODate(tk.dateKey), { weekday: 'short' })) + ' ' : ''}${tk.startTime ? esc(clock(tk.startTime)) : ''}</span>`;
    b.addEventListener('click', async () => {
      b.disabled = true;
      try {
        await store.api.updateTask(tk.id, { study: true });
        toast(t('addedToStudy'), '📚');
        renderPickList();
      } catch (e) { b.disabled = false; toast(t('saveFailed', { msg: e.message }), '⚠️'); }
    });
    box.appendChild(b);
  });
}

function setupStudyTasksUI() {
  document.querySelectorAll('#study-range .seg-btn').forEach(b => b.addEventListener('click', () => {
    studyRange = b.dataset.range;
    lsSet(RANGE_KEY, studyRange);
    renderStudyTasks();
  }));
  $('study-add-btn').addEventListener('click', e => {
    e.stopPropagation();
    const open = $('study-add-menu').classList.toggle('hidden') === false;
    $('study-add-btn').setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', e => { if (!e.target.closest('.add-menu-wrap')) closeAddMenu(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAddMenu(); });

  // From your tasks
  $('study-add-from').addEventListener('click', () => {
    closeAddMenu();
    renderPickList();
    $('study-pick-modal').classList.remove('hidden');
  });
  $('close-study-pick').addEventListener('click', () => $('study-pick-modal').classList.add('hidden'));

  // New task
  const closeNew = () => $('study-new-modal').classList.add('hidden');
  $('study-add-new').addEventListener('click', () => {
    closeAddMenu();
    $('study-new-name').value = '';
    $('study-new-date').value = todayISO();
    $('study-new-error').classList.add('hidden');
    $('study-new-modal').classList.remove('hidden');
    $('study-new-name').focus();
  });
  $('close-study-new').addEventListener('click', closeNew);
  $('cancel-study-new').addEventListener('click', closeNew);
  const save = async () => {
    const btn = $('save-study-new');
    if (btn.disabled) return;
    const name = $('study-new-name').value.trim();
    if (!name) { $('study-new-error').textContent = t('nameRequired'); $('study-new-error').classList.remove('hidden'); return; }
    btn.disabled = true;
    try {
      await store.api.createTask({ name, dateKey: $('study-new-date').value || todayISO(), study: true, studyOrigin: true });
      closeNew();
      toast(t('studyTaskAdded'), '📚');
    } catch (e) { $('study-new-error').textContent = t('saveFailed', { msg: e.message }); $('study-new-error').classList.remove('hidden'); }
    finally { btn.disabled = false; }
  };
  $('save-study-new').addEventListener('click', save);
  $('study-new-name').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); save(); } });
}

// ══════════════════════════════════════════════════════
//  PUBLIC
// ══════════════════════════════════════════════════════
export function renderStudyTab() {
  renderTimer();
  renderStreakCard();
  renderExams();
  renderSubjectProgress();
  renderStudyTasks();
}

let uiReady = false;
export function initStudyUI() {
  if (!uiReady) {
    setupTimerUI();
    setupExamUI();
    setupStudyTasksUI();
    uiReady = true;
    const refresh = () => { renderStudyTab(); saveDerived(); };
    on('tasks', refresh);
    on('sessions', refresh);
    on('exams', renderExams);
    on('categories', renderStudyTab);
    on('settings', renderStudyTab);
    on('day', refresh);
  }
  // The timer on this device may belong to someone who signed out
  syncFromStorage();
  if (timer.uid && store.user && timer.uid !== store.user.uid) { timer = freshTimer(); persist(); }
  else if (!timer.uid && store.user && timer.status !== 'idle') persist();   // older saved timer: tag its owner
  // A timer left running while the app was closed may already be over
  if (timer.status === 'running' && Date.now() >= timer.endsAt) tick();
  clearInterval(tickHandle);
  tickHandle = setInterval(tick, 500);
  renderStudyTab();
}

export function stopStudyUI() { clearInterval(tickHandle); }
