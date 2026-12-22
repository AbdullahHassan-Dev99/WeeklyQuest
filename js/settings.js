// ─── settings.js ──────────────────────────────────────
// Every user-tunable number lives here. Saved on users/{uid}.settings
// and cached in localStorage so the UI is right before Firestore answers.
// The assistant's memory and saved commands are private and saved apart (watchAiLists).
import { db } from './firebase-config.js';
import { doc, setDoc, updateDoc, onSnapshot, writeBatch, deleteField } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { t, setLang, getLang, clock } from './i18n.js';
import { store, emit, lsGet, lsSet, lsDel, saved } from './store.js';

export const DEFAULT_SETTINGS = {
  language: 'en',
  weekStart: 0,                       // 0 Sunday, 1 Monday, 6 Saturday
  defaultView: 'table',
  timetable: { startHour: 6, endHour: 23 },
  xp: { low: 10, medium: 25, high: 50, critical: 100 },
  stars: [10, 50, 100, 200, 300],
  levels: [0, 200, 500, 1000, 2000, 3500, 5500, 8000, 12000, 20000],
  pomodoro: {
    focus: 25, shortBreak: 5, longBreak: 15, longEvery: 4, xpPerSession: 15,
    autoBreak: true, autoFocus: false, sound: true, dailyGoalHours: 4,
  },
  exams: { boostEnabled: true, boostDays: 7, criticalDays: 2, remindDays: [7, 3, 1] },
  streak: { minTasks: 1, minMinutes: 25, freezesPerWeek: 1 },
  notifications: {
    enabled: false, taskLeadMin: 10, dailyReminder: true, dailyReminderTime: '20:00',
    exams: true, pomodoro: true, nudges: true,
  },
  partner: { shareStatus: true, allowNudges: true, nudgeCooldownMin: 30 },
  stats: { heatmapWeeks: 26 },
  attachments: { maxFileMB: 15 },
  assistant: { enabled: true, askMissing: true, planSessionMin: 60, planStartHour: 18, claude: true, claudeUrl: '', aiV: 0, skills: [], memory: [], name: '' },
};

const clone = o => JSON.parse(JSON.stringify(o));

// Lists that are allowed to be empty ("remind me 0 times", no saved skills…).
// The star and level lists need a fixed count, so a broken one falls back to the default.
const MAY_BE_EMPTY = new Set(['remindDays', 'skills', 'memory']);
const goodList = (key, base, list) => MAY_BE_EMPTY.has(key)
  || (list.length === base.length && list.every(n => typeof n === 'number' && Number.isFinite(n)));

function deepMerge(base, over) {
  if (!over || typeof over !== 'object') return base;
  for (const k of Object.keys(base)) {
    if (!(k in over)) continue;
    const b = base[k], o = over[k];
    if (Array.isArray(b)) { if (Array.isArray(o) && goodList(k, b, o)) base[k] = clone(o); }
    else if (b && typeof b === 'object') deepMerge(b, o);
    else if (typeof o === typeof b) base[k] = o;
  }
  return base;
}

/** Same text for the same settings, whatever order the keys came in. */
const stable = v => Array.isArray(v) ? `[${v.map(stable).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',')}}`
  : JSON.stringify(v) ?? 'null';

// The copy kept on this device belongs to one account (wq_settings_uid), so the
// next person who signs in here never inherits someone else's settings.
const CACHE_KEY = 'wq_settings', CACHE_UID = 'wq_settings_uid';
let cached = null;
try { cached = JSON.parse(lsGet(CACHE_KEY) || 'null'); } catch (e) {}
export let settings = deepMerge(clone(DEFAULT_SETTINGS), cached);

function cacheSettings() {
  lsSet(CACHE_KEY, JSON.stringify(settings));
  if (store.user) lsSet(CACHE_UID, store.user.uid);
}

// ── Private: what the user told the assistant (facts to remember, saved commands) ──
// A connected partner can read the profile, so these two lists are not saved there.
// They live in users/{uid}/weeklyNotes/ai, which firestore.rules opens to the user alone.
// The rest of the app still reads them from settings.assistant.
const aiDoc = uid => doc(db, 'users', uid, 'weeklyNotes', 'ai');
const listOf = v => (Array.isArray(v) ? clone(v) : []);
const listsOf = a => ({ memory: listOf(a?.memory), skills: listOf(a?.skills) });
const hasAny = l => !!l && (l.memory.length > 0 || l.skills.length > 0);
/** Both sets together, without the same fact or command twice; `a` wins. */
function join(a, b) {
  if (!hasAny(b)) return a;
  const add = (x, y, id) => [...x, ...y.filter(i => i && !x.some(o => o && o[id] === i[id]))];
  return { memory: add(a.memory, b.memory, 'text'), skills: add(a.skills, b.skills, 'name') };
}
let ai = null;            // the saved lists; null until the server has answered
let onProfile = null;     // lists that an older version of the site left on the profile
let aiAnswer, aiAnswered; // a promise: `ai` is known
let moving = null, cantMove = false;
function resetAiLists() { ai = onProfile = moving = null; cantMove = false; aiAnswer = new Promise(r => { aiAnswered = r; }); }
resetAiLists();
const showAiLists = () => { Object.assign(settings.assistant, clone(join(ai || listsOf(settings.assistant), onProfile))); };

/** Follow the lists (they sync to every device). Returns the stop function. */
export function watchAiLists() {
  const uid = store.user.uid;
  return onSnapshot(aiDoc(uid), snap => {
    if (!snap.exists() && snap.metadata?.fromCache) return;        // no internet yet: that's not an answer
    ai = listsOf(snap.data());
    showAiLists(); cacheSettings();
    aiAnswered();
    moveOffProfile();
  }, err => console.error('ai lists', err.code || err));
}
/** Lists still on the profile go to the private document, and leave the profile, in one step. */
function moveOffProfile() {
  if (moving || cantMove || !ai || !hasAny(onProfile) || !store.user) return moving;
  const uid = store.user.uid, before = ai, old = onProfile, all = join(ai, onProfile);
  const batch = writeBatch(db);
  batch.set(aiDoc(uid), all);
  batch.update(doc(db, 'users', uid), { 'settings.assistant.memory': deleteField(), 'settings.assistant.skills': deleteField() });
  ai = all; onProfile = null;
  const mine = saved(batch.commit()).catch(e => {
    if (moving !== mine) return;             // someone else is signed in by now
    console.error('ai lists move', e.code || e);
    cantMove = true;                         // they stay where they were; the next visit tries again
    if (ai === all) ai = before;
    onProfile = old;
  }).finally(() => { if (moving === mine) moving = null; });
  return moving = mine;
}
/** Wait until the saved lists are here: changing them earlier could wipe what another device saved. */
export async function aiListsReady() {
  if (!ai) await Promise.race([aiAnswer, new Promise(r => setTimeout(r, 8000))]);
  if (!ai) throw new Error('offline');
  await moveOffProfile();
}
/** Save the facts and / or the commands: { memory } or { skills }. */
export async function saveAiLists(change) {
  if (!store.user) return;
  await aiListsReady();
  const before = ai, mine = ai = listsOf({ ...ai, ...change });
  showAiLists(); cacheSettings();
  try { await saved(setDoc(aiDoc(store.user.uid), mine)); }
  catch (err) {
    if (ai === mine) { ai = before; showAiLists(); cacheSettings(); }
    throw err;
  }
}
/** The settings as they are written on the profile. */
function forProfile(s) {
  const { memory, skills, ...assistant } = s.assistant;
  return { ...s, assistant: hasAny(onProfile) ? { ...assistant, ...onProfile } : assistant };     // not moved yet: keep them
}

/** Fresh settings for a new account: the defaults, in the language on screen. */
export const newAccountSettings = language => ({ ...clone(DEFAULT_SETTINGS), language });

/** Signed out: forget this person's settings, keep only the language of the screen. */
export function clearSettings() {
  cached = null;
  settings = newAccountSettings(getLang());
  resetAiLists();
  lsDel(CACHE_KEY); lsDel(CACHE_UID);
}

/** Use the settings saved on the profile. Returns true if anything changed. */
export function applySettingsFromProfile(profile) {
  const before = stable(settings);
  const mine = store.user && lsGet(CACHE_UID) === store.user.uid ? cached : null;
  settings = deepMerge(clone(DEFAULT_SETTINGS), profile?.settings || mine);
  const old = listsOf(profile?.settings?.assistant);
  onProfile = hasAny(old) ? old : null;
  Object.assign(settings.assistant, listsOf(mine?.assistant));      // until the private document answers
  showAiLists();
  // Language chosen on this device before login wins over nothing saved yet
  if (!profile?.settings) settings.language = lsGet('wq_lang') || settings.language;
  // The AI became on for everyone: switch it on once for accounts that had it off from before
  if ((settings.assistant.aiV || 0) < 2) { settings.assistant.claude = true; settings.assistant.aiV = 2; }
  cacheSettings();
  setLang(settings.language);
  moveOffProfile();
  return stable(settings) !== before;
}

export async function saveSettings(next) {
  const prev = settings;
  const mine = settings = deepMerge(clone(DEFAULT_SETTINGS), next);
  if (ai) showAiLists();                      // the private lists have their own save
  cacheSettings();
  setLang(settings.language);
  // Show the change right away; the save itself can take a moment (or wait for the internet)
  emit('settings');
  if (!store.user) return;
  try {
    await saved(updateDoc(doc(db, 'users', store.user.uid), { settings: forProfile(settings) }));
  } catch (err) {
    // Not saved: go back, unless something newer was set meanwhile
    if (settings === mine) { settings = prev; if (ai) showAiLists(); cacheSettings(); setLang(settings.language); emit('settings'); }
    throw err;
  }
}

// ─── Derived helpers ───
export const xpFor = priority => Number(settings.xp[priority] ?? settings.xp.medium) || 0;

/** XP a task is worth: what it actually earned if done, else its current value. */
export const taskXP = task => Number(task.xpAwarded ?? xpFor(task.priority)) || 0;

export function starsFor(dayXP) {
  let s = 0;
  settings.stars.forEach((th, i) => { if (dayXP >= th) s = i + 1; });
  return s;
}

export function levelsList() {
  const names = t('lvlNames').split(',');
  return settings.levels.map((xp, i) => ({ level: i + 1, name: names[i] || `Lv ${i + 1}`, xp }));
}

export function calcLevel(xp) {
  const list = levelsList();
  let lv = list[0];
  for (const l of list) { if (xp >= l.xp) lv = l; else break; }
  return lv;
}

// ══════════════════════════════════════════════════════
//  SETTINGS MODAL (built from a schema)
// ══════════════════════════════════════════════════════
const hourOptions = () => Array.from({ length: 24 }, (_, h) => [h, clock(`${h}:00`)]);      // made when the window opens, in its language
const SCHEMA = [
  { sec: 'secGeneral', fields: [
    { path: 'language', type: 'select', label: 'setLanguage', options: [['en', 'English'], ['ar', 'العربية']] },
    { path: 'weekStart', type: 'select', label: 'setWeekStart', num: true, options: [[6, 'sat'], [0, 'sun'], [1, 'mon']] },
    { path: 'defaultView', type: 'select', label: 'setDefaultView', options: [['table', 'viewTable'], ['timetable', 'viewTimetable'], ['week', 'viewWeek']] },
    { path: 'timetable.startHour', type: 'select', label: 'setTtStart', num: true, options: hourOptions },
    { path: 'timetable.endHour', type: 'select', label: 'setTtEnd', num: true, options: hourOptions },
  ]},
  { sec: 'secXp', fields: [
    { path: 'xp.low', type: 'number', label: 'setXpLow', min: 0, max: 10000 },
    { path: 'xp.medium', type: 'number', label: 'setXpMedium', min: 0, max: 10000 },
    { path: 'xp.high', type: 'number', label: 'setXpHigh', min: 0, max: 10000 },
    { path: 'xp.critical', type: 'number', label: 'setXpCritical', min: 0, max: 10000 },
    { path: 'stars', type: 'list', label: 'setStars', count: 5, increasing: true },
    { path: 'levels', type: 'list', label: 'setLevels', count: 10, increasing: true },
  ]},
  { sec: 'secStudy', fields: [
    { path: 'pomodoro.focus', type: 'number', label: 'setFocus', min: 1, max: 180 },
    { path: 'pomodoro.shortBreak', type: 'number', label: 'setShort', min: 1, max: 60 },
    { path: 'pomodoro.longBreak', type: 'number', label: 'setLong', min: 1, max: 120 },
    { path: 'pomodoro.longEvery', type: 'number', label: 'setLongEvery', min: 1, max: 12 },
    { path: 'pomodoro.xpPerSession', type: 'number', label: 'setXpSession', min: 0, max: 1000 },
    { path: 'pomodoro.dailyGoalHours', type: 'number', label: 'setDailyGoal', min: 0, max: 24, step: 0.5 },
    { path: 'pomodoro.autoBreak', type: 'check', label: 'setAutoBreak' },
    { path: 'pomodoro.autoFocus', type: 'check', label: 'setAutoFocus' },
    { path: 'pomodoro.sound', type: 'check', label: 'setSound' },
  ]},
  { sec: 'secExams', fields: [
    { path: 'exams.boostEnabled', type: 'check', label: 'setBoost' },
    { path: 'exams.boostDays', type: 'number', label: 'setBoostDays', min: 0, max: 60 },
    { path: 'exams.criticalDays', type: 'number', label: 'setCritDays', min: 0, max: 60 },
    { path: 'exams.remindDays', type: 'list', label: 'setExamRemind', min: 0, max: 60, allowEmpty: true },
  ]},
  { sec: 'secStreak', fields: [
    { path: 'streak.minTasks', type: 'number', label: 'setMinTasks', min: 0, max: 50 },
    { path: 'streak.minMinutes', type: 'number', label: 'setMinMinutes', min: 0, max: 1440 },
    { path: 'streak.freezesPerWeek', type: 'number', label: 'setFreezes', min: 0, max: 7 },
  ]},
  { sec: 'secNotifs', note: 'notifNote', fields: [
    { path: 'notifications.enabled', type: 'check', label: 'setNotifs' },
    { path: 'notifications.taskLeadMin', type: 'number', label: 'setTaskLead', min: 0, max: 240 },
    { path: 'notifications.dailyReminder', type: 'check', label: 'setDailyRem' },
    { path: 'notifications.dailyReminderTime', type: 'time', label: 'setDailyRemTime' },
    { path: 'notifications.exams', type: 'check', label: 'setNotifExams' },
    { path: 'notifications.pomodoro', type: 'check', label: 'setNotifPomo' },
    { path: 'notifications.nudges', type: 'check', label: 'setNotifNudge' },
  ]},
  { sec: 'secPartner', fields: [
    { path: 'partner.shareStatus', type: 'check', label: 'setShareStatus' },
    { path: 'partner.allowNudges', type: 'check', label: 'setAllowNudges' },
    { path: 'partner.nudgeCooldownMin', type: 'number', label: 'setNudgeCooldown', min: 0, max: 1440 },
  ]},
  { sec: 'secAssistant', note: 'aiClaudeNote', fields: [
    { path: 'assistant.enabled', type: 'check', label: 'setAiEnabled' },
    { path: 'assistant.claude', type: 'check', label: 'setAiClaude' },
    { path: 'assistant.claudeUrl', type: 'url', label: 'setAiClaudeUrl' },
    { path: 'assistant.askMissing', type: 'check', label: 'setAiAsk' },
    { path: 'assistant.planSessionMin', type: 'number', label: 'setAiPlanMin', min: 15, max: 300 },
    { path: 'assistant.planStartHour', type: 'number', label: 'setAiPlanHour', min: 0, max: 23 },
  ]},
  { sec: 'secFiles', fields: [
    { path: 'attachments.maxFileMB', type: 'number', label: 'setMaxFileMB', min: 1, max: 50 },
  ]},
  { sec: 'secStats', fields: [
    { path: 'stats.heatmapWeeks', type: 'select', label: 'setHeatWeeks', num: true, options: [[12, '12'], [26, '26'], [52, '52']] },
  ]},
];

const getPath = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
function setPath(o, p, v) { const ks = p.split('.'); const last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; }

function fieldHtml(f, value) {
  const id = 'set-' + f.path.replace(/\./g, '-');
  const label = `<label for="${id}">${t(f.label)}</label>`;
  if (f.type === 'check') {
    return `<label class="set-check"><input type="checkbox" id="${id}" ${value ? 'checked' : ''}/> <span>${t(f.label)}</span></label>`;
  }
  if (f.type === 'select') {
    const opts = (typeof f.options === 'function' ? f.options() : f.options).map(([v, l]) => `<option value="${v}" ${String(v) === String(value) ? 'selected' : ''}>${t(l)}</option>`).join('');
    return `<div class="input-group">${label}<select id="${id}" class="select-field">${opts}</select></div>`;
  }
  if (f.type === 'list') {
    return `<div class="input-group">${label}<input type="text" id="${id}" inputmode="numeric" dir="ltr" value="${(value || []).join(', ')}"/></div>`;
  }
  if (f.type === 'time') {
    return `<div class="input-group">${label}<input type="time" id="${id}" value="${value || ''}"/></div>`;
  }
  if (f.type === 'url') {
    const v = String(value || '').replace(/[&"<>]/g, c => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' }[c]));
    return `<div class="input-group set-wide">${label}<input type="url" id="${id}" dir="ltr" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://" value="${v}"/></div>`;
  }
  return `<div class="input-group">${label}<input type="number" id="${id}" min="${f.min}" max="${f.max}" step="${f.step || 1}" value="${value}"/></div>`;
}

export function openSettingsModal() {
  const body = document.getElementById('settings-body');
  body.innerHTML = SCHEMA.map(s => `
    <section class="set-section">
      <h4>${t(s.sec)}</h4>
      ${s.note ? `<p class="set-note">${t(s.note)}</p>` : ''}
      <div class="set-grid">${s.fields.map(f => fieldHtml(f, getPath(settings, f.path))).join('')}</div>
    </section>`).join('');
  document.getElementById('settings-error').classList.add('hidden');
  document.getElementById('settings-modal').classList.remove('hidden');
}

function readForm() {
  const next = clone(settings);
  for (const s of SCHEMA) for (const f of s.fields) {
    const el = document.getElementById('set-' + f.path.replace(/\./g, '-'));
    const name = t(f.label);
    let v;
    if (f.type === 'check') v = el.checked;
    else if (f.type === 'select') v = f.num ? Number(el.value) : el.value;
    else if (f.type === 'time') v = el.value || '20:00';
    else if (f.type === 'url') {
      v = el.value.trim();
      if (v && !/^https:\/\/[^\s/]+\.[^\s]+$/i.test(v) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/\S*)?$/i.test(v)) throw new Error(t('invalidUrl', { field: name }));
    }
    else if (f.type === 'list') {
      v = el.value.split(/[,،\s]+/).filter(Boolean).map(Number);
      const lo = f.min ?? 0, hi = f.max ?? 1e7;
      const bad = v.some(n => !Number.isFinite(n) || n < lo || n > hi)
        || (f.count && v.length !== f.count)
        || (!f.allowEmpty && !v.length)
        || (f.increasing && v.some((n, i) => i && n <= v[i - 1]));
      if (bad) throw new Error(f.count ? t('invalidList', { field: name, n: f.count }) : t('invalidNumber', { field: name, min: lo, max: hi }));
      if (!f.increasing) v = [...new Set(v)].sort((a, b) => b - a);
    } else {
      v = Number(el.value);
      if (el.value === '' || !Number.isFinite(v) || v < f.min || v > f.max) throw new Error(t('invalidNumber', { field: name, min: f.min, max: f.max }));
      if (!f.step) v = Math.round(v);
    }
    setPath(next, f.path, v);
  }
  if (next.streak.minTasks === 0 && next.streak.minMinutes === 0) throw new Error(t('streakNeedsOne'));
  if (next.timetable.startHour >= next.timetable.endHour) throw new Error(t('ttRange'));
  if (next.exams.criticalDays > next.exams.boostDays) throw new Error(t('critBeforeBoost'));
  return next;
}

export function setupSettingsModal(showToast) {
  const modal = document.getElementById('settings-modal');
  const close = () => modal.classList.add('hidden');
  document.getElementById('close-settings-modal').addEventListener('click', close);
  document.getElementById('cancel-settings').addEventListener('click', close);
  document.getElementById('reset-settings').addEventListener('click', async () => {
    if (!confirm(t('confirmReset'))) return;
    // What the user taught the assistant isn't a setting: keep the name, skills and memory
    const { skills, memory, name, aiV } = settings.assistant;
    const next = newAccountSettings(settings.language);
    Object.assign(next.assistant, { skills, memory, name, aiV });
    try {
      await saveSettings(next);
      openSettingsModal();
      showToast(t('settingsSaved'), '⚙️');
    } catch (e) { showToast(t('saveFailed', { msg: e.message }), '⚠️'); }
  });
  document.getElementById('save-settings').addEventListener('click', async () => {
    const err = document.getElementById('settings-error');
    err.classList.add('hidden');
    let next;
    try { next = readForm(); } catch (e) { err.textContent = e.message; err.classList.remove('hidden'); return; }
    const btn = document.getElementById('save-settings');
    btn.disabled = true;
    try {
      await saveSettings(next);
      close();
      showToast(t('settingsSaved'), '⚙️');
    } catch (e) {
      err.textContent = t('saveFailed', { msg: e.message }); err.classList.remove('hidden');
    } finally { btn.disabled = false; }
  });
}
