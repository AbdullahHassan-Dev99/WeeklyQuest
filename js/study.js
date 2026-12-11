// ─── study.js ─────────────────────────────────────────
// Focus timer (Pomodoro), exams + countdown, subject weekly targets,
// streak with freezes, and the derived stats saved on the user profile.
import { db } from './firebase-config.js';
import {
  doc, collection, addDoc, updateDoc, deleteDoc, onSnapshot, query, where, increment, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { store, on, emit } from './store.js';
import { settings } from './settings.js';
import { t, locale } from './i18n.js';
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
  }, err => console.error('exams', err)));

  // ~13 months of sessions is enough for the 52-week heatmap and streaks
  const cutoff = addDays(todayISO(), -400);
  unsubs.push(onSnapshot(query(collection(db, 'users', uid, 'sessions'), where('dateKey', '>=', cutoff)), snap => {
    store.sessions = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    emit('sessions');
  }, err => console.error('sessions', err)));
}

export function stopStudyData() {
  unsubs.forEach(u => u());
  unsubs = [];
  store.exams = [];
  store.sessions = [];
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
  if (!store.user || !store.profile) return;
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
let timer = loadTimer();
let tickHandle = null;

function loadTimer() {
  try {
    const s = JSON.parse(localStorage.getItem(TIMER_KEY) || 'null');
    if (s && s.mode) return s;
  } catch (e) {}
  return freshTimer();
}
function persist() { timer.v = (timer.v || 0) + 1; timer.uid = store.user?.uid || timer.uid || ''; localStorage.setItem(TIMER_KEY, JSON.stringify(timer)); }

// The timer lives in localStorage, shared by every open tab of the app.
// Pick up changes another tab made so only one tab finishes a session.
function syncFromStorage() {
  try {
    const s = JSON.parse(localStorage.getItem(TIMER_KEY) || 'null');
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
  await addDoc(collection(db, 'users', store.user.uid, 'sessions'), {
    dateKey: toISODate(start), hour: start.getHours(), minutes, kind, xp,
    subjectId: subjectId || null, taskId: taskId || null, createdAt: serverTimestamp(),
  });
  if (taskId) updateDoc(doc(db, 'users', store.user.uid, 'tasks', taskId), { focusMinutes: increment(minutes) }).catch(() => {});
}

async function finishMode(skipped = false) {
  syncFromStorage();
  // Another tab may already have finished this run
  if (!skipped && !(timer.status === 'running' && Date.now() >= timer.endsAt)) { renderTimer(); return; }
  const p = settings.pomodoro;
  if (timer.mode === 'focus') {
    const minutes = skipped ? elapsedFocusMinutes() : timer.durationMin;
    const { subjectId, taskId, startedAt } = timer;
    setStudyingNow(false);
    if (!skipped) {
      timer.cycle = (timer.cycle || 0) + 1;
      if (p.sound) beep();
      if (settings.notifications.pomodoro) notify(t('nFocusDone'), '', 'pomodoro');
    }
    const nextMode = !skipped && timer.cycle % p.longEvery === 0 ? 'long' : 'short';
    timer = { ...timer, mode: nextMode, status: 'idle', remainingMs: 0 };
    persist();
    try {
      const xp = skipped ? 0 : p.xpPerSession;
      await recordSession(minutes, 'focus', subjectId, taskId, startedAt, xp);
      if (xp > 0) {
        await store.addXP(p.xpPerSession);
        toast(t('focusDone', { xp: p.xpPerSession }), '🎯');
      }
    } catch (e) { toast(t('saveFailed', { msg: e.message }), '⚠️'); }
    if (!skipped && p.autoBreak) startTimer();
  } else {
    if (!skipped) {
      if (p.sound) beep();
      if (settings.notifications.pomodoro) notify(t('nBreakDone'), '', 'pomodoro');
      toast(t('breakDone'), '☕');
    }
    timer = { ...timer, mode: 'focus', status: 'idle', remainingMs: 0 };
    persist();
    if (!skipped && p.autoFocus) startTimer();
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
};

export function startFocusForTask(task) {
  if (timer.status !== 'idle' && timer.mode === 'focus') { toast(t('timerRunning'), '⏳'); return; }
  timer = { ...timer, mode: 'focus', status: 'idle', subjectId: task.categoryId || '', taskId: task.id };
  startTimer();
  toast(t('focusStarted', { name: task.name }), '🎯');
}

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
  if (timer.status === 'running') document.title = `${txt} · WeeklyQuest`;
  else document.title = 'WeeklyQuest';
}

function fillTimerSelects() {
  const subSel = $('timer-subject'), taskSel = $('timer-task'), logSel = $('log-subject');
  if (!subSel) return;
  const subOpts = `<option value="">${t('noSubject')}</option>` + store.categories.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  subSel.innerHTML = subOpts;
  logSel.innerHTML = subOpts;
  subSel.value = timer.subjectId || '';
  const today = todayISO();
  const tasks = store.tasks.filter(tk => toISODate(tk.dateKey) === today && (!tk.done || tk.id === timer.taskId));
  taskSel.innerHTML = `<option value="">${t('noTask')}</option>` + tasks.map(tk => `<option value="${tk.id}">${esc(tk.name)}</option>`).join('');
  taskSel.value = tasks.some(tk => tk.id === timer.taskId) ? timer.taskId : '';
}

function renderTimer() {
  if (!$('timer-card')) return;
  const p = settings.pomodoro;
  document.querySelectorAll('.timer-mode').forEach(b => b.classList.toggle('active', b.dataset.mode === timer.mode));
  $('timer-card').dataset.mode = timer.mode;
  $('timer-start').textContent = timer.status === 'running' ? t('pause') : timer.status === 'paused' ? t('resume') : t('start');
  const locked = timer.status !== 'idle';
  $('timer-subject').disabled = locked;
  $('timer-task').disabled = locked;
  document.querySelectorAll('.timer-mode').forEach(b => { b.disabled = locked; });
  const inCycle = (timer.cycle || 0) % p.longEvery;
  $('timer-cycle').innerHTML = Array.from({ length: p.longEvery }, (_, i) => `<span class="cycle-dot ${i < inCycle ? 'on' : ''}"></span>`).join('')
    + `<span class="cycle-text">${t('sessionOf', { n: Math.min(inCycle + 1, p.longEvery), total: p.longEvery })}</span>`;
  const todayMin = minutesOn(todayISO());
  const goalMin = p.dailyGoalHours * 60;
  $('today-study-text').textContent = t('todayStudy', { min: todayMin, goal: p.dailyGoalHours });
  $('today-study-bar').style.width = `${goalMin ? Math.min(100, (todayMin / goalMin) * 100) : 0}%`;
  renderTimerTime();
}

function setupTimerUI() {
  $('timer-start').addEventListener('click', () => (timer.status === 'running' ? pauseTimer() : startTimer()));
  $('timer-reset').addEventListener('click', resetTimer);
  $('timer-skip').addEventListener('click', () => finishMode(true));
  document.querySelectorAll('.timer-mode').forEach(b => b.addEventListener('click', () => {
    if (timer.status !== 'idle') return;
    timer.mode = b.dataset.mode; persist(); renderTimer();
  }));
  $('timer-subject').addEventListener('change', e => { timer.subjectId = e.target.value; persist(); });
  $('timer-task').addEventListener('change', e => {
    timer.taskId = e.target.value;
    const tk = store.tasks.find(x => x.id === timer.taskId);
    if (tk?.categoryId) { timer.subjectId = tk.categoryId; $('timer-subject').value = tk.categoryId; }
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
      await recordSession(min, 'manual', $('log-subject').value, null, start);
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
  if ($('streak-num')) $('streak-num').textContent = s.streak;
  if ($('header-streak')) $('header-streak').textContent = `🔥 ${s.streak}`;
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
          <span>📅 ${esc(when)}${e.time ? ' · ⏰ ' + esc(e.time) : ''}</span>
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
  $('add-exam-btn').addEventListener('click', () => openExamModal());
  $('show-past-exams').addEventListener('change', renderExams);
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
//  PUBLIC
// ══════════════════════════════════════════════════════
export function renderStudyTab() {
  fillTimerSelects();
  renderTimer();
  renderStreakCard();
  renderExams();
  renderSubjectProgress();
}

let uiReady = false;
export function initStudyUI() {
  if (!uiReady) {
    setupTimerUI();
    setupExamUI();
    uiReady = true;
    const refresh = () => { renderStudyTab(); saveDerived(); };
    on('tasks', refresh);
    on('sessions', refresh);
    on('exams', renderExams);
    on('categories', renderStudyTab);
    on('settings', renderStudyTab);
    on('lang', renderStudyTab);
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
