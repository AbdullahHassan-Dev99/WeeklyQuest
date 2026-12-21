// ─── app.js ───────────────────────────────────────────
// Main application logic for WeeklyQuest: auth, schedule, subjects,
// weekly review and wiring of the study / stats / partner modules.

import { auth, db } from './firebase-config.js';
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
  onAuthStateChanged, updateProfile, sendPasswordResetEmail,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc, collection, getDoc, getDocs, setDoc, addDoc, deleteDoc,
  updateDoc, onSnapshot, serverTimestamp, deleteField,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { store, on, emit } from './store.js';
import { t, locale, dayNamesShort, applyStaticTranslations, getLang, setLang } from './i18n.js';
import {
  settings, applySettingsFromProfile, saveSettings, xpFor, taskXP, starsFor, calcLevel, levelsList,
  openSettingsModal, setupSettingsModal,
} from './settings.js';
import { toISODate, addDays, todayISO, parseISODate, weekStartDate, weekDays, startOfWeek, getWeekKeyForDate } from './dates.js';
import { startStudyData, stopStudyData, initStudyUI, stopStudyUI, renderStudyTab, startFocusForTask, examBoost, minutesOn } from './study.js';
import { initStats, renderStatsTab } from './stats.js';
import { startPartner, stopPartner, initPartnerUI, renderPartnerView } from './partner.js';
import { requestNotifPermission, startReminderLoop, stopReminderLoop } from './notify.js';
import { initGuide, maybeShowGuide } from './guide.js';
import { initAssistant, startAssistant, stopAssistant } from './assistant.js';
import { initAdmin, isBanned, watchMyRole, stopRoleWatch } from './admin.js';
import { uploadFile, openAttachment, deleteFilesOf, kindIcon, fmtSize, cleanUrl } from './attachments.js';

// ══════════════════════════════════════════════════════
//  BADGES
// ══════════════════════════════════════════════════════
const BADGES_DEF = [
  { id:'first_task',  icon:'🗡️', name:'First Quest',  ar:'أول مهمة',     desc:'Complete your first task',   arDesc:'خلّص أول مهمة',          check: s => s.totalTasks >= 1 },
  { id:'ten_tasks',   icon:'⚔️', name:'Warrior',      ar:'محارب',        desc:'Complete 10 tasks',          arDesc:'خلّص 10 مهام',           check: s => s.totalTasks >= 10 },
  { id:'fifty_tasks', icon:'🛡️', name:'Knight',       ar:'فارس',         desc:'Complete 50 tasks',          arDesc:'خلّص 50 مهمة',           check: s => s.totalTasks >= 50 },
  { id:'first_crit',  icon:'🔥', name:'Critical Hit', ar:'ضربة قاضية',   desc:'Complete a Critical task',   arDesc:'خلّص مهمة حرجة',          check: s => s.criticalDone >= 1 },
  { id:'streak_3',    icon:'🌟', name:'On Fire',      ar:'مولّع',        desc:'3-day streak',               arDesc:'3 أيام ورا بعض',         check: s => s.bestStreak >= 3 },
  { id:'streak_7',    icon:'💫', name:'Week Warrior', ar:'بطل الأسبوع',  desc:'7-day streak',               arDesc:'7 أيام ورا بعض',         check: s => s.bestStreak >= 7 },
  { id:'streak_30',   icon:'🌙', name:'Unstoppable',  ar:'مفيش وقفة',    desc:'30-day streak',              arDesc:'30 يوم ورا بعض',         check: s => s.bestStreak >= 30 },
  { id:'xp_500',      icon:'⚡', name:'Energized',    ar:'مشحون',        desc:'Earn 500 XP total',          arDesc:'اجمع 500 XP',            check: s => s.totalXP >= 500 },
  { id:'xp_5000',     icon:'🌩️', name:'Thunder Lord', ar:'سيد الرعد',    desc:'Earn 5000 XP total',         arDesc:'اجمع 5000 XP',           check: s => s.totalXP >= 5000 },
  { id:'full_day',    icon:'🏆', name:'Perfect Day',  ar:'يوم كامل',     desc:'Complete all tasks in a day', arDesc:'خلّص كل مهام يوم',      check: s => s.perfectDays >= 1 },
  { id:'first_focus', icon:'🍅', name:'Focused',      ar:'مركّز',        desc:'Finish a focus session',     arDesc:'خلّص جلسة تركيز',        check: s => s.focusSessions >= 1 },
  { id:'hours_10',    icon:'📖', name:'Bookworm',     ar:'دودة كتب',     desc:'Study 10 hours',             arDesc:'ذاكر 10 ساعات',          check: s => s.studyHours >= 10 },
  { id:'hours_50',    icon:'🧠', name:'Scholar',      ar:'عالِم',        desc:'Study 50 hours',             arDesc:'ذاكر 50 ساعة',           check: s => s.studyHours >= 50 },
  { id:'level5',      icon:'👑', name:'Royalty',      ar:'ملكي',         desc:'Reach Level 5',              arDesc:'وصّل ليفل 5',            check: s => s.level >= 5 },
  { id:'partner',     icon:'🤝', name:'Accountable',  ar:'ملتزم',        desc:'Connect with a partner',     arDesc:'اتوصل بشريك',            check: s => s.hasPartner },
  { id:'categories3', icon:'🏷️', name:'Organizer',    ar:'منظّم',        desc:'Create 3 subjects',          arDesc:'اعمل 3 مواد',            check: s => s.categoriesCount >= 3 },
];

// ══════════════════════════════════════════════════════
//  STATE
// ══════════════════════════════════════════════════════
let currentUser        = null;
let userProfile        = null;
let allTasks           = [];
let categories         = [];
let tasksUnsub         = null;
let profileUnsub       = null;
let weeklyNotes        = { benefits:[], negative:[], improvements:[] };
let currentWeekOffset  = 0;
let weeklyItemSection  = null;
let editingTaskId      = null;
let filterState        = { priority: 'all', category: 'all', status: 'all' };
let selectedDateKey    = null;
// "cards" was replaced by the week grid
const normView = v => (v === 'cards' ? 'week' : ['table', 'timetable', 'week'].includes(v) ? v : 'table');
let currentScheduleView = normView(localStorage.getItem('wq_schedule_view') || settings.defaultView);

// Expose live state to the other modules
Object.defineProperties(store, {
  user:       { get: () => currentUser },
  tasks:      { get: () => allTasks },
  categories: { get: () => categories },
  profile:    { get: () => userProfile, set: v => { userProfile = v; } },
});
store.addXP = (delta, extra) => updateUserStats(delta, extra);

// Actions other modules (the assistant) can run, with the same side effects as the UI
const SUBJECT_COLORS = ['#7c3aed', '#22d3ee', '#f472b6', '#fbbf24', '#34d399', '#fb923c', '#60a5fa', '#f87171'];
store.api = {
  async createTask(fields) {
    const dateKey = toISODate(fields.dateKey) || todayISO();
    const payload = {
      name: fields.name, startTime: fields.startTime || null, endTime: fields.endTime || null,
      priority: fields.priority || 'medium', categoryId: fields.categoryId || null, notes: fields.notes || null,
      dateKey, weekKey: getWeekKeyForDate(dateKey), attachments: [], done: false, createdAt: serverTimestamp(),
    };
    if (fields.study) { payload.study = true; if (fields.studyOrigin) payload.studyOrigin = true; }
    const ref = await addDoc(collection(db, 'users', currentUser.uid, 'tasks'), payload);
    if (!allTasks.some(tk => tk.id === ref.id)) allTasks.push({ id: ref.id, ...payload });
    renderActiveScheduleView(); renderWeekStrip(); updateDayStats(); emit('tasks');
    return ref.id;
  },
  async updateTask(id, patch) {
    const p = { ...patch };
    if (p.dateKey) { p.dateKey = toISODate(p.dateKey); p.weekKey = getWeekKeyForDate(p.dateKey); }
    await updateDoc(doc(db, 'users', currentUser.uid, 'tasks', id), p);
    const local = allTasks.find(tk => tk.id === id);
    if (local) Object.assign(local, p);
    renderActiveScheduleView(); renderWeekStrip(); updateDayStats(); emit('tasks');
  },
  toggleTask: task => toggleTask(task),
  deleteTask: id => deleteTask(id, { ask: false }),
  async addSubject(name) {
    const color = SUBJECT_COLORS[categories.length % SUBJECT_COLORS.length];
    const ref = await addDoc(collection(db, 'users', currentUser.uid, 'categories'), { name, color, weeklyTarget: 0 });
    categories.push({ id: ref.id, name, color, weeklyTarget: 0 });
    renderCategorySelects(); emit('categories');
    setDoc(doc(db, 'users', currentUser.uid), { categoriesCount: categories.length }, { merge: true }).catch(() => {});
    return ref.id;
  },
  async deleteSubject(id) {
    await deleteDoc(doc(db, 'users', currentUser.uid, 'categories', id));
    categories = categories.filter(c => c.id !== id);
    renderCategorySelects(); renderCategoryManager(); renderActiveScheduleView();
    emit('categories');
  },
  async updateSubject(id, patch) {
    await updateDoc(doc(db, 'users', currentUser.uid, 'categories', id), patch);
    const local = categories.find(c => c.id === id);
    if (local) Object.assign(local, patch);
    renderCategorySelects(); renderCategoryManager(); renderActiveScheduleView();
    emit('categories');
  },
  showDay(iso) { document.querySelector('.tab-btn[data-tab="schedule"]')?.click(); selectDate(iso); },
  openEditTask: task => openEditTask(task),
};

const $ = id => document.getElementById(id);

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

const renderStars = (count, max = 5) => '⭐'.repeat(Math.max(0, Math.min(max, count))) + '☆'.repeat(Math.max(0, max - count));
const matchesDate = (task, iso) => !!task && toISODate(task.dateKey) === iso;
const fmtDate = (d, opts) => d.toLocaleDateString(locale(), opts);

function showToast(msg, icon = '✅') {
  const toast = $('toast');
  $('toast-icon').textContent = icon;
  $('toast-msg').textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => toast.classList.add('hidden'), 3000);
}

function showXpPopup(xp) {
  const pop = $('xp-popup');
  $('xp-popup-val').textContent = xp;
  pop.classList.remove('hidden');
  clearTimeout(pop._timeout);
  pop._timeout = setTimeout(() => pop.classList.add('hidden'), 2000);
}

/** Day XP = completed tasks on that day + focus-session XP on that day. */
function dayXP(iso) {
  const tasksXP = allTasks.filter(tk => tk.done && matchesDate(tk, iso)).reduce((s, tk) => s + taskXP(tk), 0);
  const sessXP = (store.sessions || []).filter(s => s.dateKey === iso).reduce((a, s) => a + (Number(s.xp) || 0), 0);
  return tasksXP + sessXP;
}

// ══════════════════════════════════════════════════════
//  THEME
// ══════════════════════════════════════════════════════
function applyTheme(theme) {
  if (!theme || theme === 'cosmic') theme = 'eclipse';   // Knight was removed; Eclipse is the default
  document.documentElement.dataset.theme = theme;
  localStorage.setItem('wq_theme', theme);
  document.querySelectorAll('.theme-option').forEach(opt => opt.classList.toggle('active', opt.dataset.theme === theme));
}
applyTheme(localStorage.getItem('wq_theme') || 'eclipse');

$('theme-toggle-btn').addEventListener('click', e => { e.stopPropagation(); $('theme-dropdown').classList.toggle('hidden'); });
document.querySelectorAll('.theme-option').forEach(opt => opt.addEventListener('click', () => {
  applyTheme(opt.dataset.theme);
  $('theme-dropdown').classList.add('hidden');
}));
document.addEventListener('click', e => {
  if (!$('theme-dropdown').contains(e.target) && e.target !== $('theme-toggle-btn')) $('theme-dropdown').classList.add('hidden');
});

// ══════════════════════════════════════════════════════
//  LANGUAGE (works before login too)
// ══════════════════════════════════════════════════════
applyStaticTranslations();

async function toggleLanguage() {
  const language = getLang() === 'ar' ? 'en' : 'ar';
  if (currentUser) { await saveSettings({ ...settings, language }); return; } // saveSettings re-renders
  settings.language = language;
  setLang(language);
}
$('auth-lang-btn').addEventListener('click', toggleLanguage);
$('lang-btn').addEventListener('click', toggleLanguage);

// ══════════════════════════════════════════════════════
//  AUTH
// ══════════════════════════════════════════════════════
function showForm(id) {
  ['login-form', 'register-form', 'forgot-form'].forEach(f => $(f).classList.toggle('active', f === id));
}
$('go-register').addEventListener('click', () => showForm('register-form'));
$('go-login').addEventListener('click', () => showForm('login-form'));
$('go-login-from-forgot').addEventListener('click', () => showForm('login-form'));
$('go-forgot').addEventListener('click', () => {
  showForm('forgot-form');
  $('forgot-error').classList.add('hidden');
  $('forgot-success').classList.add('hidden');
  const loginEmail = $('login-email').value.trim();
  if (loginEmail) $('forgot-email').value = loginEmail;
  $('forgot-email').focus();
});

$('forgot-btn').addEventListener('click', async () => {
  const email = $('forgot-email').value.trim();
  const errEl = $('forgot-error'), succEl = $('forgot-success'), btn = $('forgot-btn');
  errEl.classList.add('hidden'); succEl.classList.add('hidden');
  if (!email) { errEl.textContent = t('enterEmail'); errEl.classList.remove('hidden'); return; }
  btn.disabled = true; btn.textContent = t('sendingLink');
  try {
    await sendPasswordResetEmail(auth, email);
    succEl.textContent = t('resetSent'); succEl.classList.remove('hidden');
    showToast(t('resetSentToast'), '📧');
  } catch (e) {
    errEl.textContent = friendlyAuthError(e.code); errEl.classList.remove('hidden');
  } finally {
    btn.disabled = false; btn.textContent = t('sendResetLink');
  }
});

$('login-btn').addEventListener('click', async () => {
  const email = $('login-email').value.trim(), pass = $('login-password').value;
  $('login-error').classList.add('hidden');
  if (!email || !pass) { showAuthError('login-error', t('fillAll')); return; }
  try {
    $('login-btn').textContent = t('loggingIn');
    await signInWithEmailAndPassword(auth, email, pass);
  } catch (e) {
    showAuthError('login-error', friendlyAuthError(e.code));
  } finally { $('login-btn').textContent = t('login'); }
});
$('login-password').addEventListener('keydown', e => { if (e.key === 'Enter') $('login-btn').click(); });

// Show / hide password (eye button inside the field)
document.querySelectorAll('.pass-toggle').forEach(btn => {
  btn.addEventListener('click', () => {
    const input = $(btn.dataset.target);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(show));
    btn.setAttribute('aria-label', t(show ? 'hidePassword' : 'showPassword'));
    input.focus();
  });
});

// While an account is being created the app waits for its profile to be written,
// so the first screen already has the user's name and settings.
let pendingRegistration = null;

$('register-btn').addEventListener('click', async () => {
  const name = $('reg-name').value.trim(), email = $('reg-email').value.trim(), pass = $('reg-password').value;
  $('reg-error').classList.add('hidden');
  if (!name || !email || !pass) { showAuthError('reg-error', t('fillAll')); return; }
  if (pass.length < 6) { showAuthError('reg-error', t('passShort')); return; }
  if ($('register-btn').disabled) return;
  $('register-btn').disabled = true;
  $('register-btn').textContent = t('creating');
  pendingRegistration = (async () => {
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    await updateProfile(cred.user, { displayName: name });
    await setDoc(doc(db, 'users', cred.user.uid), {
      displayName: name, email, totalXP: 0, totalTasks: 0,
      criticalDone: 0, streak: 0, bestStreak: 0, perfectDays: 0, categoriesCount: 0,
      hasPartner: false, level: 1, createdAt: serverTimestamp(),
      settings: { ...settings, language: getLang() },
    });
  })();
  try {
    await pendingRegistration;
  } catch (e) {
    showAuthError('reg-error', friendlyAuthError(e.code));
  } finally {
    pendingRegistration = null;
    $('register-btn').disabled = false;
    $('register-btn').textContent = t('createAccount');
  }
});

$('logout-btn').addEventListener('click', () => { $('user-dropdown').classList.add('hidden'); signOut(auth); });

function showAuthError(id, msg) { const el = $(id); el.textContent = msg; el.classList.remove('hidden'); }
function friendlyAuthError(code) { const m = t(code); return m === code ? t('somethingWrong') : m; }

function kickedOut() {
  signOut(auth).catch(() => {});
  showAuthError('login-error', t('accountBanned'));
}

function teardown() {
  if (tasksUnsub) { tasksUnsub(); tasksUnsub = null; }
  if (profileUnsub) { profileUnsub(); profileUnsub = null; }
  stopStudyData(); stopStudyUI(); stopPartner(); stopReminderLoop(); stopAssistant(); stopRoleWatch();
  allTasks = []; categories = []; userProfile = null;
}

onAuthStateChanged(auth, async user => {
  if (user) {
    if (pendingRegistration) await pendingRegistration.catch(() => {});
    if (auth.currentUser !== user) return;   // signed out meanwhile
    // A kicked account is signed straight back out
    if (await isBanned(user)) { kickedOut(); return; }
    currentUser = user;
    $('auth-overlay').classList.add('hidden');
    $('app').classList.remove('hidden');
    await initApp();
  } else {
    currentUser = null;
    teardown();
    document.title = 'WeeklyQuest';
    ['user-dropdown', 'theme-dropdown'].forEach(id => $(id).classList.add('hidden'));
    document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden'));
    $('auth-overlay').classList.remove('hidden');
    $('app').classList.add('hidden');
  }
});

// ══════════════════════════════════════════════════════
//  APP INIT
// ══════════════════════════════════════════════════════
let appWired = false;

async function initApp() {
  selectedDateKey = todayISO();
  const uref = doc(db, 'users', currentUser.uid);
  const snap = await getDoc(uref);
  userProfile = snap.exists() ? snap.data() : {};
  if (!snap.exists()) {
    // An account whose profile was never written: create it so later updates work
    const base = { displayName: currentUser.displayName || '', email: currentUser.email || '', totalXP: 0, totalTasks: 0, createdAt: serverTimestamp() };
    await setDoc(uref, base, { merge: true }).catch(e => console.error('profile create', e));
    userProfile = { ...base };
  }
  applySettingsFromProfile(userProfile);
  currentScheduleView = normView(localStorage.getItem('wq_schedule_view') || settings.defaultView);

  renderIdentity();

  if (!appWired) {
    appWired = true;
    // One part failing to start must not stop the others (e.g. Study Buddy)
    const safe = (name, fn) => { try { fn(); } catch (e) { console.error(`init ${name}`, e); } };
    safe('schedule', setupScheduleControls);
    safe('settings', () => setupSettingsModal(showToast));
    safe('study', initStudyUI);
    safe('stats', initStats);
    safe('guide', initGuide);
    safe('partner', initPartnerUI);
    safe('assistant', initAssistant);
    on('settings', onSettingsChanged);
    on('sessions', () => { updateDayStats(); updateHeaderStats(); if (activeTab() === 'weekly') renderWeeklyReview(); });
    on('exams', () => renderActiveScheduleView());
    on('profile', updateHeaderStats);
  } else {
    try { initStudyUI(); } catch (e) { console.error('init study', e); }
  }

  const run = (name, fn) => { try { fn(); } catch (e) { console.error(`start ${name}`, e); } };
  try { await loadCategories(); } catch (e) { console.error('categories', e); }
  run('tasks', loadTasks);
  run('profile', watchProfile);
  run('study', () => startStudyData(showToast));
  run('partner', () => startPartner(showToast));
  run('reminders', startReminderLoop);
  run('guide', () => maybeShowGuide(currentUser.uid));
  run('assistant', startAssistant);
  run('role', () => watchMyRole(currentUser, kickedOut));
  run('admin', () => initAdmin(showToast));

  renderPriorityOptions();
  updateHeaderStats();
  renderWeeklyReview();
}

// Keep profile + settings in sync across devices
function watchProfile() {
  if (profileUnsub) profileUnsub();
  let lastSettings = JSON.stringify(settings);
  profileUnsub = onSnapshot(doc(db, 'users', currentUser.uid), snap => {
    if (!snap.exists()) return;
    userProfile = snap.data();
    const incoming = JSON.stringify(userProfile.settings || null);
    if (userProfile.settings && incoming !== lastSettings) {
      applySettingsFromProfile(userProfile);
      lastSettings = JSON.stringify(settings);
      emit('settings');
    }
    renderIdentity();
    updateHeaderStats();
    renderPartnerView();
  });
}

// Name shown in the header. The Firestore profile wins: right after sign-up the
// auth user may not have its displayName yet.
function displayName() {
  return (userProfile?.displayName || currentUser?.displayName || (currentUser?.email || '').split('@')[0] || '?').trim();
}
function initialsOf(name) {
  const words = name.split(/\s+/).filter(Boolean);
  const chars = words.length > 1 ? [...words[0]][0] + [...words[1]][0] : [...name].slice(0, 2).join('');
  return chars.toUpperCase();
}
function renderIdentity() {
  if (!currentUser) return;
  const name = displayName();
  $('user-initials').textContent = initialsOf(name);
  $('dropdown-name').textContent = name;
  $('dropdown-email').textContent = currentUser.email;
}

$('edit-name-btn').addEventListener('click', () => {
  $('user-dropdown').classList.add('hidden');
  $('name-input').value = displayName();
  $('name-modal').classList.remove('hidden');
  $('name-input').focus();
});
const closeNameModal = () => $('name-modal').classList.add('hidden');
$('close-name-modal').addEventListener('click', closeNameModal);
$('cancel-name').addEventListener('click', closeNameModal);
$('name-input').addEventListener('keydown', e => { if (e.key === 'Enter') $('save-name').click(); });
$('save-name').addEventListener('click', async () => {
  const name = $('name-input').value.trim().slice(0, 40);
  if (!name) { $('name-input').focus(); return; }
  try {
    await updateProfile(currentUser, { displayName: name });
    await setDoc(doc(db, 'users', currentUser.uid), { displayName: name }, { merge: true });
    userProfile = { ...userProfile, displayName: name };
    renderIdentity();
    closeNameModal();
    showToast(t('nameSaved'));
  } catch (err) {
    showToast(t('saveFailed', { msg: err.message }), '⚠️');
  }
});

function onSettingsChanged() {
  applyStaticTranslations();
  renderPriorityOptions();
  renderCategorySelects();
  renderActiveScheduleView();
  renderWeekStrip();
  updateDayStats();
  updateHeaderStats();
  if (activeTab() === 'weekly') renderWeeklyReview();
  renderStudyTab();
  renderStatsTab();
}

// ══════════════════════════════════════════════════════
//  TABS & MENUS
// ══════════════════════════════════════════════════════
const activeTab = () => document.querySelector('.tab-btn.active')?.dataset.tab;

document.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  $(`tab-${btn.dataset.tab}-panel`).classList.add('active');
  const tab = btn.dataset.tab;
  if (tab === 'schedule') { renderActiveScheduleView(); renderWeekStrip(); updateDayStats(); }
  if (tab === 'study') renderStudyTab();
  if (tab === 'weekly') renderWeeklyReview();
  if (tab === 'stats') renderStatsTab();
  if (tab === 'partner') renderPartnerView();
}));

$('user-avatar-btn').addEventListener('click', e => { e.stopPropagation(); $('user-dropdown').classList.toggle('hidden'); });
$('user-dropdown').addEventListener('click', e => e.stopPropagation());
document.addEventListener('click', () => $('user-dropdown').classList.add('hidden'));

$('settings-btn').addEventListener('click', () => { $('user-dropdown').classList.add('hidden'); openSettingsModal(); });

$('notif-btn').addEventListener('click', async () => {
  $('user-dropdown').classList.add('hidden');
  const res = await requestNotifPermission();
  if (res === 'granted') {
    if (!settings.notifications.enabled) await saveSettings({ ...settings, notifications: { ...settings.notifications, enabled: true } });
    showToast(t('notifsOn'), '🔔');
  } else if (res === 'unsupported') showToast(t('notifsUnsupported'), '⚠️');
  else showToast(t('notifsBlocked'), '⚠️');
});

// Close any modal by clicking its dark background or pressing Escape
document.querySelectorAll('.modal-overlay').forEach(ov => ov.addEventListener('mousedown', e => { if (e.target === ov) ov.classList.add('hidden'); }));
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden')); });

// ══════════════════════════════════════════════════════
//  SUBJECTS (stored in the "categories" collection)
// ══════════════════════════════════════════════════════
async function loadCategories() {
  try {
    const snap = await getDocs(collection(db, 'users', currentUser.uid, 'categories'));
    categories = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) { console.error('Error loading subjects:', err); }
  renderCategorySelects();
  emit('categories');
}

function renderCategorySelects() {
  $('task-category').innerHTML = `<option value="">${t('selectSubject')}</option>`;
  categories.forEach(c => $('task-category').appendChild(new Option(c.name, c.id)));
  const f = $('category-filter');
  f.innerHTML = `<option value="all">${t('allSubjects')}</option>`;
  categories.forEach(c => f.appendChild(new Option(c.name, c.id)));
  f.value = categories.some(c => c.id === filterState.category) ? filterState.category : 'all';
}

function renderCategoryManager() {
  const list = $('category-list-manage');
  list.innerHTML = '';
  if (!categories.length) { list.innerHTML = `<p class="wcard-empty">${t('noSubjects')}</p>`; return; }
  categories.forEach(c => {
    const item = document.createElement('div');
    item.className = 'category-item';
    item.innerHTML = `
      <span class="cat-dot" style="background:${c.color || '#7c3aed'}"></span>
      <span class="cat-name">${escapeHtml(c.name)}</span>
      <button class="cat-del-btn" title="${t('del')}">🗑️</button>`;
    item.querySelector('.cat-del-btn').addEventListener('click', () => deleteCategory(c.id));
    list.appendChild(item);
  });
}

$('manage-categories-btn').addEventListener('click', openSubjects);
$('study-subjects-btn')?.addEventListener('click', openSubjects);
function openSubjects() { renderCategoryManager(); $('category-modal').classList.remove('hidden'); }
$('close-category-modal').addEventListener('click', () => $('category-modal').classList.add('hidden'));
$('close-cat-footer').addEventListener('click', () => $('category-modal').classList.add('hidden'));

let addingSubject = false;
$('add-category-btn').addEventListener('click', async () => {
  const name = $('new-category-input').value.trim();
  const color = $('new-category-color').value;
  const weeklyTarget = 0;
  if (!name) { $('new-category-input').focus(); return; }
  if (addingSubject) return;
  if (categories.some(c => (c.name || '').trim().toLowerCase() === name.toLowerCase())) {
    showToast(t('subjectExists', { name }), '⚠️'); return;
  }
  addingSubject = true;
  try {
    const ref = await addDoc(collection(db, 'users', currentUser.uid, 'categories'), { name, color, weeklyTarget });
    categories.push({ id: ref.id, name, color, weeklyTarget });
    $('new-category-input').value = '';
    renderCategorySelects(); renderCategoryManager();
    emit('categories');
    showToast(t('subjectAdded'), '📚');
    setDoc(doc(db, 'users', currentUser.uid), { categoriesCount: categories.length }, { merge: true }).catch(() => {});
  } catch (err) {
    showToast(t('saveFailed', { msg: err.message }), '⚠️');
  } finally { addingSubject = false; }
});
['new-category-input'].forEach(id => $(id).addEventListener('keydown', e => { if (e.key === 'Enter') $('add-category-btn').click(); }));

async function deleteCategory(id) {
  if (!confirm(t('confirmDeleteSubject'))) return;
  try { await deleteDoc(doc(db, 'users', currentUser.uid, 'categories', id)); }
  catch (err) { showToast(t('saveFailed', { msg: err.message }), '⚠️'); return; }
  categories = categories.filter(c => c.id !== id);
  renderCategorySelects(); renderCategoryManager(); renderActiveScheduleView();
  emit('categories');
  showToast(t('subjectDeleted'), '🗑️');
}

// ══════════════════════════════════════════════════════
//  TASKS: REAL-TIME SYNC
// ══════════════════════════════════════════════════════
function loadTasks() {
  if (tasksUnsub) tasksUnsub();
  tasksUnsub = onSnapshot(collection(db, 'users', currentUser.uid, 'tasks'), snap => {
    allTasks = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderActiveScheduleView();
    renderWeekStrip();
    updateDayStats();
    updateHeaderStats();
    if (activeTab() === 'weekly') renderWeeklyReview();
    emit('tasks');
  }, err => {
    console.error('Tasks onSnapshot error:', err);
    showToast(t('syncError', { msg: err.message }), '⚠️');
  });
}

function getSelectedDayTasks() {
  return filterTasks(allTasks.filter(tk => matchesDate(tk, selectedDateKey)));
}

function filterTasks(list) {
  if (filterState.priority !== 'all') list = list.filter(tk => examBoost(tk).priority === filterState.priority);
  if (filterState.category !== 'all') list = list.filter(tk => tk.categoryId === filterState.category);
  if (filterState.status !== 'all') list = list.filter(tk => filterState.status === 'done' ? tk.done : !tk.done);
  return list.sort((a, b) => {
    if (a.startTime && b.startTime) return a.startTime.localeCompare(b.startTime);
    if (a.startTime) return -1;
    if (b.startTime) return 1;
    return (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0);
  });
}

/** Shared pieces of a task's display, used by all three views. */
function taskView(task) {
  const cat = categories.find(c => c.id === task.categoryId);
  const boost = examBoost(task);
  // A finished task keeps the priority it was completed at
  const prio = task.done ? (task.donePriority || task.priority || 'medium') : boost.priority;
  const xp = task.done ? taskXP(task) : xpFor(prio);
  const catHtml = cat
    ? `<span class="table-cat-badge" style="background:${cat.color}22;color:var(--text-primary);border:1px solid ${cat.color}66"><span class="cat-dot" style="background:${cat.color}"></span>${escapeHtml(cat.name)}</span>`
    : '';
  const examHtml = boost.exam && boost.days !== null
    ? `<span class="exam-chip ${boost.days <= settings.exams.criticalDays ? 'urgent' : ''}" title="${escapeHtml(boost.exam.title)}">${boost.days === 0 ? t('examToday') : t('examIn', { n: boost.days })}</span>`
    : '';
  const prioHtml = `<span class="table-prio-badge" style="background:color-mix(in srgb, var(--prio-${prio}) 14%, transparent);color:var(--text-primary)" ${boost.boosted ? `title="${t('boosted')}"` : ''}>
      <span class="prio-dot" style="background:var(--prio-${prio})"></span>${t(prio).replace(/^\S+\s/, '')}${boost.boosted ? ' ⬆' : ''}
      <span class="table-xp-pill">+${xp} XP</span></span>`;
  const nAtt = (task.attachments || []).length;
  const attHtml = nAtt ? `<span class="att-chip" title="${t('attCount', { n: nAtt })}">📎 ${nAtt}</span>` : '';
  const focusMin = task.focusMinutes ? `<span class="focus-min">🍅 ${t('studyMinShort', { min: task.focusMinutes })}</span>` : '';
  const focusBtn = task.done ? '' : `<button class="task-action-btn focus-btn" title="${t('focusOn')}">▶</button>`;
  const actions = `<div class="table-actions">${focusBtn}
      <button class="task-action-btn edit-btn" title="${t('edit')}">✏️</button>
      <button class="task-action-btn delete delete-btn" title="${t('del')}">🗑️</button></div>`;
  return { cat, prio, xp, catHtml, examHtml, prioHtml, focusMin, attHtml, actions };
}

function bindTaskActions(el, task) {
  el.querySelectorAll('.table-check, .task-check, .table-status-pill').forEach(b => b.addEventListener('click', () => toggleTask(task)));
  el.querySelector('.focus-btn')?.addEventListener('click', () => startFocusForTask(task));
  el.querySelector('.edit-btn').addEventListener('click', () => openEditTask(task));
  el.querySelector('.delete-btn').addEventListener('click', () => deleteTask(task.id));
}

function renderActiveScheduleView() {
  if (!currentUser) return;
  updateDateDisplays();
  $('view-schedule-table-container').classList.toggle('hidden', currentScheduleView !== 'table');
  $('view-timetable-container').classList.toggle('hidden', currentScheduleView !== 'timetable');
  $('view-week-container').classList.toggle('hidden', currentScheduleView !== 'week');
  document.querySelectorAll('.view-switch-btn').forEach(b => b.classList.toggle('active', b.dataset.view === currentScheduleView));
  if (currentScheduleView === 'table') renderScheduleTable();
  else if (currentScheduleView === 'timetable') renderTimetableGrid();
  else renderWeekGrid();
  // Tell the user when filters hide tasks, so an "empty" day isn't a mystery
  const inView = currentScheduleView === 'week' ? weekOf(selectedDateKey) : [selectedDateKey];
  const all = allTasks.filter(tk => inView.includes(toISODate(tk.dateKey)));
  const hidden = all.length - filterTasks(all).length;
  $('filter-note').classList.toggle('hidden', hidden <= 0);
  if (hidden > 0) $('filter-note-text').textContent = t('filteredOut', { n: hidden });
  const anyFilter = Object.values(filterState).some(v => v !== 'all');
  $('filters-dot').classList.toggle('hidden', !anyFilter);
}

function clearFilters() {
  filterState = { priority: 'all', category: 'all', status: 'all' };
  ['priority-filter', 'status-filter'].forEach(id => $(id).querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c.dataset.value === 'all')));
  $('category-filter').value = 'all';
  renderActiveScheduleView();
}

// ──── VIEW 1: TABLE ────
function renderScheduleTable() {
  const tbody = $('schedule-table-tbody');
  tbody.innerHTML = '';
  const dayTasks = getSelectedDayTasks();
  $('table-empty').classList.toggle('hidden', dayTasks.length > 0);
  dayTasks.forEach(task => {
    const v = taskView(task);
    const tr = document.createElement('tr');
    tr.className = `schedule-row ${task.done ? 'done' : ''}`;
    tr.dataset.priority = v.prio;
    tr.innerHTML = `
      <td class="table-time-cell">${task.startTime
        ? `<span class="table-time-badge">⏰ ${task.startTime}${task.endTime ? ' → ' + task.endTime : ''}</span>`
        : `<span class="table-time-empty">${t('anytime')}</span>`}</td>
      <td class="table-quest-cell">
        <div class="table-quest-title-wrap">
          <div class="table-check ${task.done ? 'checked' : ''}" title="${task.done ? t('markPending') : t('complete')}"></div>
          <span class="table-quest-title">${escapeHtml(task.name)}</span>
        </div>
        <div class="table-quest-extra">${v.examHtml}${v.focusMin}${v.attHtml}</div>
        ${task.notes ? `<div class="table-quest-notes">📝 ${escapeHtml(task.notes)}</div>` : ''}
      </td>
      <td>${v.catHtml || '<span style="color:var(--text-muted);font-size:0.75rem">—</span>'}</td>
      <td>${v.prioHtml}</td>
      <td><span class="table-status-pill ${task.done ? 'done' : 'pending'}">${task.done ? t('statusDone') : t('statusPending')}</span></td>
      <td>${v.actions}</td>`;
    bindTaskActions(tr, task);
    tbody.appendChild(tr);
  });
}

// ──── VIEW 2: HOURLY TIMETABLE ────
const formatHourLabel = h => new Date(2000, 0, 1, h).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' });

function renderTimetableGrid() {
  const grid = $('timetable-grid');
  grid.innerHTML = '';
  const dayTasks = getSelectedDayTasks();
  const timed = dayTasks.filter(tk => !!tk.startTime);
  const untimed = dayTasks.filter(tk => !tk.startTime);
  // Full day: 24 hours, shown as two halves of 12 (AM / PM)
  const loose = untimed;

  $('untimed-quests-box').classList.toggle('hidden', !loose.length);
  $('untimed-count').textContent = t('questsN', { n: loose.length });
  $('untimed-list').innerHTML = '';
  loose.forEach(task => {
    const card = createTimetableQuestCard(task);
    const btn = document.createElement('button');
    btn.className = 'task-action-btn set-time-btn';
    btn.title = t('setTime');
    btn.textContent = '⏰';
    btn.addEventListener('click', () => { openEditTask(task); $('task-start').focus(); });
    card.querySelector('.table-actions')?.prepend(btn);
    $('untimed-list').appendChild(card);
  });

  const isToday = selectedDateKey === todayISO();
  const now = new Date();
  const halves = [
    { key: 'amHalf', from: 0 },
    { key: 'pmHalf', from: 12 },
  ];
  halves.forEach(({ key, from }) => {
    const half = document.createElement('div');
    half.className = 'tt-half';
    if (isToday && now.getHours() >= from && now.getHours() < from + 12) half.classList.add('is-current');
    half.innerHTML = `<div class="tt-half-head">${escapeHtml(t(key))}</div>`;
    for (let h = from; h < from + 12; h++) {
      const hourStr = String(h).padStart(2, '0') + ':00';
      const row = document.createElement('div');
      row.className = 'time-row';
      row.innerHTML = `<div class="time-label">${formatHourLabel(h)}</div>`;
      if (isToday && now.getHours() === h) {
        row.classList.add('is-now');
        const marker = document.createElement('div');
        marker.className = 'current-time-marker';
        marker.style.top = `${(now.getMinutes() / 60) * 100}%`;
        // Hover the red line to see the exact time now
        const tip = document.createElement('span');
        tip.className = 'now-tip';
        const nowText = () => new Date().toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' });
        tip.textContent = nowText();
        marker.appendChild(tip);
        marker.addEventListener('mouseenter', () => { tip.textContent = nowText(); });
        marker.title = t('nowIs', { time: nowText() });
        row.appendChild(marker);
      }
      const slot = document.createElement('div');
      slot.className = 'time-slot';
      const here = timed.filter(tk => parseInt(tk.startTime, 10) === h);
      here.forEach(task => slot.appendChild(createTimetableQuestCard(task)));
      // A task that runs past its first hour also shows in the hours it covers
      timed.filter(tk => coversHour(tk, h)).forEach(task => slot.appendChild(createContinueChip(task)));
      // Clicking an empty part of an hour adds a task at that hour (works on phones too)
      slot.addEventListener('click', e => { if (e.target === slot) openAddTask(selectedDateKey, hourStr); });
      const addBtn = document.createElement('button');
      addBtn.className = 'time-slot-add-btn';
      addBtn.textContent = t('addAt', { time: formatHourLabel(h) });
      addBtn.addEventListener('click', () => openAddTask(selectedDateKey, hourStr));
      slot.appendChild(addBtn);
      row.appendChild(slot);
      half.appendChild(row);
    }
    grid.appendChild(half);
  });
}

function coversHour(task, h) {
  if (!task.startTime || !task.endTime) return false;
  const [sh] = task.startTime.split(':').map(Number);
  const [eh, em] = task.endTime.split(':').map(Number);
  if (!(eh > sh)) return false;      // same hour or ends after midnight: only its first hour
  return h > sh && (h < eh || (h === eh && em > 0));
}
function createContinueChip(task) {
  const v = taskView(task);
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = `tt-continue ${task.done ? 'done' : ''}`;
  chip.dataset.priority = v.prio;
  const cat = categories.find(c => c.id === task.categoryId);
  if (cat?.color) chip.style.setProperty('--cont-color', cat.color);
  chip.innerHTML = `<span class="tt-continue-name">↳ ${escapeHtml(task.name)}</span><span class="tt-continue-time">${t('until', { time: task.endTime })}</span>`;
  chip.title = `${task.name} · ${task.startTime} - ${task.endTime}`;
  chip.addEventListener('click', e => { e.stopPropagation(); openEditTask(task); });
  return chip;
}

function createTimetableQuestCard(task) {
  const v = taskView(task);
  const card = document.createElement('div');
  card.className = `timetable-quest-card ${task.done ? 'done' : ''}`;
  card.dataset.priority = v.prio;
  card.innerHTML = `
    <div class="table-check ${task.done ? 'checked' : ''}" title="${t('complete')}"></div>
    <span class="t-quest-name">${escapeHtml(task.name)}</span>
    ${task.startTime ? `<span class="t-quest-time">${task.startTime}${task.endTime ? ' - ' + task.endTime : ''}</span>` : ''}
    ${v.catHtml}${v.examHtml}${v.attHtml}
    <span class="table-xp-pill">+${v.xp} XP</span>
    ${v.actions}`;
  bindTaskActions(card, task);
  return card;
}

// ──── VIEW 3: WEEK GRID (days down the side, hours across the top) ────
const weekOf = iso => { const s = toISODate(startOfWeek(iso)); return Array.from({ length: 7 }, (_, i) => addDays(s, i)); };

function renderWeekGrid() {
  const grid = $('week-grid');
  const days = weekOf(selectedDateKey);
  const { startHour, endHour } = settings.timetable;
  const hours = Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i);
  const names = dayNamesShort();
  const today = todayISO();
  const weekTasks = filterTasks(allTasks.filter(tk => days.includes(toISODate(tk.dateKey))));
  grid.style.gridTemplateColumns = `var(--wk-day-col) var(--wk-any-col) repeat(${hours.length}, minmax(var(--wk-hour-col), 1fr))`;
  grid.innerHTML = '';

  const cell = (cls, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; grid.appendChild(d); return d; };
  cell('wk-corner');
  cell('wk-head wk-any-head', escapeHtml(t('anytimeCol')));
  hours.forEach(h => cell('wk-head', escapeHtml(formatHourLabel(h))));

  const nowH = new Date().getHours();
  days.forEach(iso => {
    const d = parseISODate(iso);
    const dayCell = cell(`wk-day ${iso === today ? 'is-today' : ''} ${iso === selectedDateKey ? 'is-selected' : ''}`,
      `<span class="wk-day-name">${escapeHtml(names[d.getDay()])}</span><span class="wk-day-num">${d.getDate()}</span>`);
    dayCell.title = fmtDate(d, { weekday: 'long', month: 'long', day: 'numeric' });
    dayCell.addEventListener('click', () => selectDate(iso));

    const dayTasks = weekTasks.filter(tk => toISODate(tk.dateKey) === iso);
    const hourOf = tk => tk.startTime ? parseInt(tk.startTime, 10) : null;
    const slot = (cls, list, hour) => {
      const c = cell(cls);
      list.forEach(tk => c.appendChild(weekChip(tk)));
      c.addEventListener('click', e => {
        if (e.target !== c) return;
        openAddTask(iso, hour === null ? null : String(hour).padStart(2, '0') + ':00');
        if (hour === null) $('task-start').value = '';
      });
      return c;
    };
    slot('wk-cell wk-any', dayTasks.filter(tk => hourOf(tk) === null || hourOf(tk) < startHour || hourOf(tk) > endHour), null);
    hours.forEach(h => slot(`wk-cell ${iso === today && h === nowH ? 'is-now' : ''}`, dayTasks.filter(tk => hourOf(tk) === h), h));
  });

  // Bring the selected day's current hour into view the first time
  const scroller = grid.parentElement;
  if (!scroller.dataset.scrolled) {
    scroller.dataset.scrolled = '1';
    const target = grid.querySelector('.wk-cell.is-now');
    if (target) { const a = target.getBoundingClientRect(), c = scroller.getBoundingClientRect(); scroller.scrollBy({ left: (a.left + a.width / 2) - (c.left + c.width / 2) }); }
  }
}

function weekChip(task) {
  const v = taskView(task);
  const chip = document.createElement('div');
  chip.className = `wk-task ${task.done ? 'done' : ''}`;
  chip.dataset.priority = v.prio;
  const n = (task.attachments || []).length;
  chip.innerHTML = `<div class="table-check ${task.done ? 'checked' : ''}" title="${task.done ? t('markPending') : t('complete')}"></div>
    <div class="wk-task-body"><span class="wk-task-name">${escapeHtml(task.name)}</span>
    <span class="wk-task-meta">${task.startTime ? task.startTime + (task.endTime ? '–' + task.endTime : '') : ''}${n ? ` · 📎${n}` : ''}</span></div>`;
  chip.title = task.name;
  chip.querySelector('.table-check').addEventListener('click', e => { e.stopPropagation(); toggleTask(task); });
  chip.addEventListener('click', () => openEditTask(task));
  return chip;
}

// ══════════════════════════════════════════════════════
//  WEEK STRIP & DAY NAVIGATION
// ══════════════════════════════════════════════════════
function selectDate(iso) {
  selectedDateKey = iso;
  renderActiveScheduleView();
  renderWeekStrip();
  updateDayStats();
}

function setupScheduleControls() {
  $('prev-day-btn').addEventListener('click', () => changeSelectedDate(-1));
  $('next-day-btn').addEventListener('click', () => changeSelectedDate(1));
  $('go-today-btn').addEventListener('click', () => selectDate(todayISO()));
  $('date-jump-input').addEventListener('change', e => { if (e.target.value) selectDate(toISODate(e.target.value)); });

  document.querySelectorAll('.view-switch-btn').forEach(btn => btn.addEventListener('click', () => {
    currentScheduleView = btn.dataset.view;
    localStorage.setItem('wq_schedule_view', currentScheduleView);
    renderActiveScheduleView();
  }));
  $('table-add-first-btn').addEventListener('click', () => openAddTask(selectedDateKey));

  $('priority-filter').addEventListener('click', e => {
    const chip = e.target.closest('.chip'); if (!chip) return;
    $('priority-filter').querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    filterState.priority = chip.dataset.value;
    renderActiveScheduleView();
  });
  $('status-filter').addEventListener('click', e => {
    const chip = e.target.closest('.chip'); if (!chip) return;
    $('status-filter').querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    filterState.status = chip.dataset.value;
    renderActiveScheduleView();
  });
  $('category-filter').addEventListener('change', e => { filterState.category = e.target.value; renderActiveScheduleView(); });
  $('clear-filters-btn').addEventListener('click', clearFilters);
  // Filters stay folded away until asked for, so the page stays calm
  $('filters-toggle').addEventListener('click', () => {
    const open = $('schedule-filters').classList.toggle('open');
    $('filters-toggle').setAttribute('aria-expanded', String(open));
  });
}

function changeSelectedDate(delta) {
  const d = parseISODate(selectedDateKey);
  d.setDate(d.getDate() + delta);
  selectDate(toISODate(d));
}

function updateDateDisplays() {
  const d = parseISODate(selectedDateKey);
  const isToday = selectedDateKey === todayISO();
  $('today-date').textContent = fmtDate(d, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  $('nav-day-label').textContent = isToday ? t('today') : fmtDate(d, { weekday: 'short' });
  $('nav-day-date').textContent = fmtDate(d, { month: 'short', day: 'numeric', year: 'numeric' });
  $('date-jump-input').value = selectedDateKey;
}

function renderWeekStrip() {
  const container = $('week-strip-container');
  if (!container || !selectedDateKey) return;
  container.innerHTML = '';
  const first = startOfWeek(selectedDateKey);
  const names = dayNamesShort();
  const todayStr = todayISO();
  for (let i = 0; i < 7; i++) {
    const d = new Date(first); d.setDate(d.getDate() + i);
    const iso = toISODate(d);
    const dayTasks = allTasks.filter(tk => matchesDate(tk, iso));
    const done = dayTasks.filter(tk => tk.done).length;
    const card = document.createElement('div');
    card.className = `strip-day-card ${iso === selectedDateKey ? 'active' : ''} ${iso === todayStr ? 'is-today' : ''}`;
    card.innerHTML = `
      <span class="strip-day-name">${names[d.getDay()]}</span>
      <span class="strip-day-num">${d.getDate()}</span>
      <div class="strip-day-meta"><span class="strip-day-badge">${dayTasks.length ? `${done}/${dayTasks.length}` : '0'}</span></div>`;
    card.addEventListener('click', () => selectDate(iso));
    container.appendChild(card);
  }
  // On phones the strip scrolls sideways: keep the selected day in view
  const active = container.querySelector('.strip-day-card.active');
  if (active && container.scrollWidth > container.clientWidth + 1) {
    const a = active.getBoundingClientRect(), c = container.getBoundingClientRect();
    container.scrollBy({ left: (a.left + a.width / 2) - (c.left + c.width / 2) });
  }
}

// ══════════════════════════════════════════════════════
//  TASK ACTIONS
// ══════════════════════════════════════════════════════
const busyTasks = new Set();
async function toggleTask(task) {
  if (busyTasks.has(task.id)) return;     // ignore clicks while the last one is saving
  busyTasks.add(task.id);
  const nowDone = !task.done;
  const prio = examBoost(task).priority;            // computed before the flip
  const xp = nowDone ? xpFor(prio) : taskXP(task);
  const wasCritical = nowDone ? prio === 'critical' : (task.critical ?? task.priority === 'critical');

  const local = allTasks.find(x => x.id === task.id);
  if (local) { local.done = nowDone; local.donePriority = nowDone ? prio : undefined; local.xpAwarded = nowDone ? xp : undefined; }
  renderActiveScheduleView(); renderWeekStrip(); updateDayStats();

  try {
    await updateDoc(doc(db, 'users', currentUser.uid, 'tasks', task.id), nowDone
      ? { done: true, xpAwarded: xp, critical: prio === 'critical', donePriority: prio }
      : { done: false, xpAwarded: deleteField(), critical: deleteField(), donePriority: deleteField() });
    if (nowDone) { showXpPopup(xp); showToast(t('questCompleted', { xp }), '✅'); }
    await updateUserStats(nowDone ? xp : -xp, { tasks: nowDone ? 1 : -1, critical: wasCritical ? (nowDone ? 1 : -1) : 0 });
  } catch (err) {
    console.error('Error toggling task:', err);
    showToast(t('saveFailed', { msg: err.message }), '⚠️');
  } finally { busyTasks.delete(task.id); }
}

// Stat updates are read-modify-write, so run them one at a time
let statsQueue = Promise.resolve();
function updateUserStats(xpDelta, extra = {}) {
  const run = statsQueue.then(() => applyUserStats(xpDelta, extra));
  statsQueue = run.catch(() => {});
  return run;
}
async function applyUserStats(xpDelta, { tasks = 0, critical = 0 } = {}) {
  const uref = doc(db, 'users', currentUser.uid);
  const snap = await getDoc(uref);
  const data = snap.data() || {};
  const totalXP = Math.max(0, (data.totalXP || 0) + xpDelta);
  const totalTasks = Math.max(0, (data.totalTasks || 0) + tasks);
  const criticalDone = Math.max(0, (data.criticalDone || 0) + critical);
  const level = calcLevel(totalXP).level;
  await setDoc(uref, { totalXP, totalTasks, criticalDone, level }, { merge: true });
  userProfile = { ...userProfile, totalXP, totalTasks, criticalDone, level };
  updateHeaderStats();
}

async function deleteTask(id, { ask = true } = {}) {
  if (ask && !confirm(t('confirmDelete'))) return;
  const task = allTasks.find(tk => tk.id === id);
  allTasks = allTasks.filter(tk => tk.id !== id);
  renderActiveScheduleView(); renderWeekStrip(); updateDayStats();
  try {
    await deleteDoc(doc(db, 'users', currentUser.uid, 'tasks', id));
    showToast(t('questDeleted'), '🗑️');
    deleteFilesOf(currentUser.uid, task?.attachments);
    // A finished task gave XP: take it back so XP can't be farmed by complete + delete
    if (task?.done) {
      const wasCritical = task.critical ?? task.priority === 'critical';
      await updateUserStats(-taskXP(task), { tasks: -1, critical: wasCritical ? -1 : 0 });
    }
  } catch (err) {
    showToast(t('saveFailed', { msg: err.message }), '⚠️');
  }
}

// ──── Task modal ────
$('open-add-task').addEventListener('click', () => openAddTask(selectedDateKey));
$('close-task-modal').addEventListener('click', closeTaskModal);
$('cancel-task-modal').addEventListener('click', closeTaskModal);
$('save-task-btn').addEventListener('click', saveTask);
$('task-name').addEventListener('keydown', e => { if (e.key === 'Enter') saveTask(); });

function renderPriorityOptions() {
  const sel = $('task-priority');
  const cur = sel.value || 'medium';
  sel.innerHTML = ['low', 'medium', 'high', 'critical'].map(p => `<option value="${p}">${t(p)} (${xpFor(p)} XP)</option>`).join('');
  sel.value = cur;
}

function fillTaskModal(title, task) {
  $('task-modal-title').textContent = title;
  $('task-name').value = task.name || '';
  $('task-date').value = task.dateKey || selectedDateKey || todayISO();
  $('task-start').value = task.startTime || '';
  $('task-end').value = task.endTime || '';
  $('task-priority').value = task.priority || 'medium';
  $('task-category').value = task.categoryId || '';
  $('task-notes').value = task.notes || '';
  modalAtts = (task.attachments || []).map(a => ({ ...a }));
  removedAtts = [];
  $('att-link-row').classList.add('hidden');
  $('att-link-url').value = ''; $('att-link-name').value = '';
  $('att-hint').textContent = t('attHint', { mb: settings.attachments.maxFileMB });
  renderAttList();
  $('task-modal-error').classList.add('hidden');
  $('task-modal').classList.remove('hidden');
  $('task-name').focus();
}

/** Suggested start time for a new task: the next full hour today, 09:00 on other days,
 *  kept inside the hours the hourly view shows. */
function defaultStartTime(iso) {
  const { startHour, endHour } = settings.timetable;
  let h = iso === todayISO() ? new Date().getHours() + 1 : 9;
  h = Math.min(Math.max(h, startHour), endHour);
  return String(h).padStart(2, '0') + ':00';
}

function openAddTask(initialDate = null, initialStartTime = null) {
  editingTaskId = null;
  const day = initialDate || selectedDateKey || todayISO();
  fillTaskModal(t('newQuest'), { dateKey: day, startTime: initialStartTime || defaultStartTime(day) });
}

function openEditTask(task) {
  editingTaskId = task.id;
  fillTaskModal(t('editQuest'), { ...task, dateKey: toISODate(task.dateKey) });
}

function closeTaskModal() { $('task-modal').classList.add('hidden'); }

async function saveTask() {
  if ($('save-task-btn').disabled) return;    // already saving (double click / Enter)
  const name = $('task-name').value.trim();
  if (!name) { showTaskError(t('nameRequired')); return; }
  const st = $('task-start').value, en = $('task-end').value;
  if (en && !st) { showTaskError(t('endNeedsStart')); return; }
  if (st && en && en <= st) { showTaskError(t('endBeforeStart')); return; }
  const taskDateISO = toISODate($('task-date').value) || selectedDateKey || todayISO();
  const payload = {
    name,
    startTime:  $('task-start').value || null,
    endTime:    $('task-end').value || null,
    priority:   $('task-priority').value,
    categoryId: $('task-category').value || null,
    notes:      $('task-notes').value.trim() || null,
    dateKey:    taskDateISO,
    weekKey:    getWeekKeyForDate(taskDateISO),
  };
  const saveBtn = $('save-task-btn');
  saveBtn.disabled = true; saveBtn.textContent = t('saving');
  const uploaded = [];
  try {
    // Upload new files first; the task only points at files that are fully stored
    const pending = modalAtts.filter(a => a.pending);
    const finalAtts = [];
    for (const a of modalAtts) {
      if (!a.pending) { finalAtts.push(stripAtt(a)); continue; }
      const i = pending.indexOf(a) + 1;
      const att = await uploadFile(currentUser.uid, a.file, p =>
        { saveBtn.textContent = t('uploading', { i, n: pending.length, pct: Math.round(p * 100) }); });
      uploaded.push(att); finalAtts.push(att);
      Object.assign(a, att, { pending: false, file: null });
    }
    payload.attachments = finalAtts;
    if (editingTaskId) {
      await updateDoc(doc(db, 'users', currentUser.uid, 'tasks', editingTaskId), payload);
      const idx = allTasks.findIndex(tk => tk.id === editingTaskId);
      if (idx !== -1) allTasks[idx] = { ...allTasks[idx], ...payload };
      showToast(t('questUpdated'), '✏️');
    } else {
      payload.done = false;
      payload.createdAt = serverTimestamp();
      const ref = await addDoc(collection(db, 'users', currentUser.uid, 'tasks'), payload);
      if (!allTasks.some(tk => tk.id === ref.id)) allTasks.push({ id: ref.id, ...payload });
      showToast(t('questScheduled'), '⚔️');
    }
    uploaded.length = 0;
    deleteFilesOf(currentUser.uid, removedAtts);
    closeTaskModal();
    selectDate(taskDateISO);
  } catch (err) {
    // Files uploaded for a task that didn't save would be orphans
    if (uploaded.length) {
      deleteFilesOf(currentUser.uid, uploaded);
      modalAtts = modalAtts.filter(a => !uploaded.some(u => u.id === a.id));
      renderAttList();
    }
    showTaskError(t('saveFailed', { msg: err.message }));
  } finally {
    saveBtn.disabled = false; saveBtn.textContent = t('saveQuest');
  }
}

// ──── Attachments in the task modal ────
let modalAtts = [], removedAtts = [];
const stripAtt = a => {
  const o = { id: a.id, kind: a.kind, name: a.name };
  if (a.kind === 'link') o.url = a.url; else { o.size = a.size || 0; o.type = a.type || ''; }
  return o;
};

function renderAttList() {
  const box = $('att-list');
  box.innerHTML = '';
  modalAtts.forEach(a => {
    const row = document.createElement('div');
    row.className = 'att-item' + (a.pending ? ' pending' : '');
    const sub = a.kind === 'link' ? (() => { try { return new URL(a.url).hostname; } catch { return a.url; } })()
      : fmtSize(a.size) + (a.pending ? ' · ' + t('notSavedYet') : '');
    row.innerHTML = `<span class="att-icon">${kindIcon(a)}</span>
      <button type="button" class="att-open" title="${escapeHtml(a.name)}"><span class="att-name">${escapeHtml(a.name)}</span><span class="att-sub">${escapeHtml(sub)}</span></button>
      <button type="button" class="att-remove" title="${t('removeAtt')}">✕</button>`;
    row.querySelector('.att-open').addEventListener('click', () => openAtt(a));
    row.querySelector('.att-remove').addEventListener('click', () => {
      modalAtts = modalAtts.filter(x => x !== a);
      if (!a.pending && a.kind === 'file') removedAtts.push(a);
      renderAttList();
    });
    box.appendChild(row);
  });
}

async function openAtt(a) {
  if (a.pending) {
    const url = URL.createObjectURL(a.file);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
    return;
  }
  try { await openAttachment(currentUser.uid, a); }
  catch (err) { showToast(t('openFailed', { msg: err.message }), '⚠️'); }
}

$('att-file-btn').addEventListener('click', () => $('att-file-input').click());
$('att-file-input').addEventListener('change', e => {
  const max = settings.attachments.maxFileMB * 1024 * 1024;
  for (const file of e.target.files) {
    if (file.size > max) { showTaskError(t('fileTooBig', { name: file.name, size: fmtSize(file.size), mb: settings.attachments.maxFileMB })); continue; }
    modalAtts.push({ id: 'tmp' + Math.random().toString(36).slice(2), kind: 'file', pending: true, file, name: file.name, size: file.size, type: file.type || '' });
  }
  e.target.value = '';
  renderAttList();
});
$('att-link-btn').addEventListener('click', () => {
  $('att-link-row').classList.toggle('hidden');
  if (!$('att-link-row').classList.contains('hidden')) $('att-link-url').focus();
});
function addLink() {
  const url = cleanUrl($('att-link-url').value);
  if (!url) { showTaskError(t('badLink')); return; }
  const name = $('att-link-name').value.trim() || new URL(url).hostname + new URL(url).pathname.replace(/\/$/, '');
  modalAtts.push({ id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind: 'link', url, name });
  $('att-link-url').value = ''; $('att-link-name').value = '';
  $('att-link-row').classList.add('hidden');
  $('task-modal-error').classList.add('hidden');
  renderAttList();
}
$('att-link-add').addEventListener('click', addLink);
['att-link-url', 'att-link-name'].forEach(id => $(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addLink(); } }));

function showTaskError(msg) { $('task-modal-error').textContent = msg; $('task-modal-error').classList.remove('hidden'); }

// ──── Header & day stats ────
function updateDayStats() {
  if (!selectedDateKey) return;
  const dayTasks = allTasks.filter(tk => matchesDate(tk, selectedDateKey));
  const done = dayTasks.filter(tk => tk.done).length;
  const xp = dayXP(selectedDateKey);
  $('today-xp-display').textContent = `${xp} XP`;
  $('today-stars-display').textContent = renderStars(starsFor(xp));
  const pct = dayTasks.length ? Math.round((done / dayTasks.length) * 100) : 0;
  $('day-progress-badge').textContent = t('questsDone', { done, total: dayTasks.length, pct });
}

function updateHeaderStats() {
  const p = userProfile || {};
  $('header-xp').textContent = `${p.totalXP || 0} XP`;
  $('header-stars').textContent = `${starsFor(dayXP(todayISO()))} ⭐`;
  $('header-streak').textContent = `🔥 ${p.streak || 0}`;
}

// ══════════════════════════════════════════════════════
//  WEEKLY REVIEW
// ══════════════════════════════════════════════════════
const notesKey = () => getWeekKeyForDate(weekStartDate(currentWeekOffset));

async function loadWeeklyNotes() {
  try {
    const snap = await getDoc(doc(db, 'users', currentUser.uid, 'weeklyNotes', notesKey()));
    weeklyNotes = snap.exists() ? snap.data() : { benefits:[], negative:[], improvements:[] };
  } catch (err) {
    weeklyNotes = { benefits:[], negative:[], improvements:[] };
  }
}

const saveWeeklyNotes = () => setDoc(doc(db, 'users', currentUser.uid, 'weeklyNotes', notesKey()), weeklyNotes);

let weeklyRenderToken = 0;
async function renderWeeklyReview() {
  if (!currentUser) return;
  const token = ++weeklyRenderToken;
  await loadWeeklyNotes();
  if (token !== weeklyRenderToken) return;
  renderWeekStats();
  renderWeeklyNotesSections();
  renderBadges();
  renderDayByDay();
  renderLevelJourney();
}

function renderWeekStats() {
  const days = weekDays(currentWeekOffset);
  const first = parseISODate(days[0]), last = parseISODate(days[6]);
  $('week-range-display').textContent =
    `${fmtDate(first, { month: 'short', day: 'numeric' })} – ${fmtDate(last, { month: 'short', day: 'numeric', year: 'numeric' })}`;
  const daySet = new Set(days);
  const weekTasks = allTasks.filter(tk => daySet.has(toISODate(tk.dateKey)));
  const done = weekTasks.filter(tk => tk.done);
  const weekXP = days.reduce((s, d) => s + dayXP(d), 0);
  const weekStars = days.reduce((s, d) => s + starsFor(dayXP(d)), 0);
  const rate = weekTasks.length ? Math.round((done.length / weekTasks.length) * 100) : 0;
  const lv = calcLevel(userProfile?.totalXP || 0);
  $('week-total-xp').textContent = weekXP;
  $('week-total-stars').textContent = weekStars;
  $('week-level').textContent = `Lv ${lv.level}`;
  $('week-level-badge').textContent = lv.name;
  $('week-tasks-done').textContent = done.length;
  $('week-completion-rate').textContent = t('pctDone', { pct: rate });
  const maxWeekXP = 7 * settings.stars[settings.stars.length - 1];
  $('week-xp-bar').style.width = `${Math.min(100, (weekXP / maxWeekXP) * 100)}%`;
  $('week-star-row').textContent = renderStars(Math.round(weekStars / 7));
}

function renderWeeklyNotesSections() {
  renderNoteList('benefits', $('benefits-list'), $('benefits-empty'));
  renderNoteList('negative', $('negative-list'), $('negative-empty'));
  renderNoteList('improvements', $('improvements-list'), $('improvements-empty'));
}

function renderNoteList(key, listEl, emptyEl) {
  listEl.innerHTML = '';
  const items = weeklyNotes[key] || [];
  emptyEl.classList.toggle('hidden', items.length > 0);
  const dotColor = { benefits:'var(--neon-green)', negative:'var(--neon-red)', improvements:'var(--neon-cyan)' }[key];
  items.forEach((text, idx) => {
    const li = document.createElement('li');
    li.className = 'wcard-item';
    li.innerHTML = `<span class="wcard-item-dot" style="background:${dotColor}"></span>
      <span class="wcard-item-text">${escapeHtml(text)}</span>
      <button class="wcard-item-del" title="${t('del')}">✕</button>`;
    li.querySelector('.wcard-item-del').addEventListener('click', async () => {
      const removed = weeklyNotes[key].splice(idx, 1);
      renderWeeklyNotesSections();
      try { await saveWeeklyNotes(); }
      catch (err) { weeklyNotes[key].splice(idx, 0, ...removed); renderWeeklyNotesSections(); showToast(t('saveFailed', { msg: err.message }), '⚠️'); }
    });
    listEl.appendChild(li);
  });
}

document.querySelectorAll('.wcard-add-btn').forEach(btn => btn.addEventListener('click', () => {
  weeklyItemSection = btn.dataset.section;
  $('weekly-item-modal-title').textContent = t({ benefits: 'addBenefit', negative: 'addNegative', improvements: 'addImprovement' }[weeklyItemSection] || 'addEntry');
  $('weekly-item-text').value = '';
  $('weekly-item-modal').classList.remove('hidden');
  $('weekly-item-text').focus();
}));
$('close-weekly-item-modal').addEventListener('click', () => $('weekly-item-modal').classList.add('hidden'));
$('cancel-weekly-item').addEventListener('click', () => $('weekly-item-modal').classList.add('hidden'));
let savingNote = false;
$('save-weekly-item').addEventListener('click', async () => {
  const text = $('weekly-item-text').value.trim();
  if (!text || !weeklyItemSection || savingNote) { $('weekly-item-text').focus(); return; }
  savingNote = true;
  const list = (weeklyNotes[weeklyItemSection] ||= []);
  list.push(text);
  try {
    await saveWeeklyNotes();
    $('weekly-item-modal').classList.add('hidden');
    showToast(t('entrySaved'), '✅');
  } catch (err) {
    list.pop();
    showToast(t('saveFailed', { msg: err.message }), '⚠️');
  } finally { savingNote = false; renderWeeklyNotesSections(); }
});
$('weekly-item-text').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('save-weekly-item').click(); } });

$('prev-week-btn').addEventListener('click', () => { currentWeekOffset--; renderWeeklyReview(); });
$('next-week-btn').addEventListener('click', () => { currentWeekOffset++; renderWeeklyReview(); });

function renderLevelJourney() {
  const totalXP = userProfile?.totalXP || 0;
  const current = calcLevel(totalXP);
  const list = levelsList();
  // Show a window of 6 levels around the current one
  const startIdx = Math.max(0, Math.min(list.length - 6, current.level - 3));
  const container = $('level-journey');
  container.innerHTML = '';
  list.slice(startIdx, startIdx + 6).forEach(lv => {
    const div = document.createElement('div');
    div.className = `level-row ${lv.level === current.level ? 'current-level' : ''}`;
    div.innerHTML = `<span class="level-num">${totalXP >= lv.xp ? '✅' : '🔒'} Lv${lv.level}</span>
      <span class="level-name">${escapeHtml(lv.name)}</span>
      <span class="level-xp-req">${lv.xp.toLocaleString()} XP</span>`;
    container.appendChild(div);
  });
}

function renderBadges() {
  const sessions = store.sessions || [];
  const p = userProfile || {};
  const stats = {
    totalXP: p.totalXP || 0, totalTasks: p.totalTasks || 0, criticalDone: p.criticalDone || 0,
    bestStreak: Math.max(p.bestStreak || 0, p.streak || 0), perfectDays: p.perfectDays || 0,
    level: calcLevel(p.totalXP || 0).level, hasPartner: !!p.hasPartner,
    categoriesCount: Math.max(p.categoriesCount || 0, categories.length),
    focusSessions: sessions.filter(s => s.kind === 'focus').length,
    studyHours: sessions.reduce((a, s) => a + (Number(s.minutes) || 0), 0) / 60,
  };
  const ar = getLang() === 'ar';
  const grid = $('badges-grid');
  grid.innerHTML = '';
  if ($('badges-count')) $('badges-count').textContent = `${BADGES_DEF.filter(b => b.check(stats)).length}/${BADGES_DEF.length}`;
  BADGES_DEF.forEach(b => {
    const unlocked = b.check(stats);
    const div = document.createElement('div');
    div.className = `badge-item ${unlocked ? 'unlocked' : 'locked'}`;
    div.title = ar ? b.arDesc : b.desc;
    div.innerHTML = `<span class="badge-icon">${b.icon}</span>
      <span class="badge-name">${ar ? b.ar : b.name}</span>
      <span class="badge-desc">${ar ? b.arDesc : b.desc}</span>`;
    grid.appendChild(div);
  });
}

function renderDayByDay() {
  const container = $('days-row');
  container.innerHTML = '';
  const names = dayNamesShort();
  const todayStr = todayISO();
  weekDays(currentWeekOffset).forEach(dk => {
    const d = parseISODate(dk);
    const xp = dayXP(dk);
    const min = minutesOn(dk);
    const pill = document.createElement('div');
    pill.className = `day-pill ${dk === todayStr ? 'today' : ''}`;
    pill.innerHTML = `<div class="day-name">${names[d.getDay()]} ${d.getDate()}</div>
      <div class="day-stars">${renderStars(starsFor(xp))}</div>
      <div class="day-xp">${xp} XP</div>
      <div class="day-min">${min ? '🍅 ' + t('studyMinShort', { min }) : '&nbsp;'}</div>`;
    container.appendChild(pill);
  });
}
