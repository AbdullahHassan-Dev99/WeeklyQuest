// ─── partner.js ───────────────────────────────────────
// Partner link (stored in Firestore so security rules can check it),
// live "studying now" status, nudges, weekly challenge, head-to-head.
//
// Data model:
//   users/{owner}/partners/{otherUid}  → otherUid may read owner's data
//   users/{uid}/nudges/{id}            → nudges waiting for uid
//   users/{uid}.challenge              → { week, type, target }
import { db } from './firebase-config.js';
import {
  doc, collection, getDoc, setDoc, addDoc, deleteDoc, updateDoc, onSnapshot, query, where, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { store, on, lsGet, lsSet, lsDel, saved } from './store.js';
import { settings, taskXP, calcLevel, starsFor } from './settings.js';
import { t } from './i18n.js';
import { toISODate, todayISO, addDays, weekDays, getWeekKeyForDate } from './dates.js';
import { notify } from './notify.js';

const $ = id => document.getElementById(id);
let toast = () => {};
let partners = [];          // [{ id, name }]
let selectedId = lsGet('wq_partner_sel') || '';
let unsubs = [];            // listeners on my own data
let pUnsubs = [];           // listeners on the selected partner
let pData = { profile: null, tasks: [], sessions: [] };
let ticker = null;

// The old, guessable code. Only used to delete the ones already published.
function generateInviteCode(uid, weekKey) {
  let hash = 0;
  const str = uid + weekKey;
  for (let i = 0; i < str.length; i++) { hash = ((hash << 5) - hash) + str.charCodeAt(i); hash |= 0; }
  return `QUEST-${Math.abs(hash).toString(16).toUpperCase().padStart(8, '0').slice(0, 6)}`;
}

/** XP, tasks done and study minutes inside the current week. */
export function weekTotals(tasks, sessions) {
  const days = new Set(weekDays(0));
  const wTasks = tasks.filter(tk => days.has(toISODate(tk.dateKey)));
  const done = wTasks.filter(tk => tk.done);
  const wSess = sessions.filter(s => days.has(s.dateKey));
  const minutes = wSess.reduce((a, s) => a + (Number(s.minutes) || 0), 0);
  const byDay = {};
  done.forEach(tk => { const d = toISODate(tk.dateKey); byDay[d] = (byDay[d] || 0) + taskXP(tk); });
  wSess.forEach(s => { byDay[s.dateKey] = (byDay[s.dateKey] || 0) + (Number(s.xp) || 0); });
  const xp = Object.values(byDay).reduce((a, n) => a + n, 0);
  // Stars are earned per day, the same way My Week counts them
  const stars = Object.values(byDay).reduce((a, n) => a + starsFor(n), 0);
  return { xp, stars, done: done.length, total: wTasks.length, minutes, hours: +(minutes / 60).toFixed(1) };
}

// My display name: the profile is the source of truth (the auth user can lag behind)
const myName = () => (store.profile?.displayName || store.user?.displayName || (store.user?.email || '').split('@')[0] || '').trim();
const initials = name => {
  const w = String(name || '?').trim().split(/\s+/).filter(Boolean);
  return (w.length > 1 ? [...w[0]][0] + [...w[1]][0] : [...(w[0] || '?')].slice(0, 2).join('')).toUpperCase();
};

const challengeValue = (ch, totals) => ch.type === 'xp' ? totals.xp : ch.type === 'tasks' ? totals.done : totals.hours;
const thisWeekId = () => weekDays(0)[0];

// ══════════════════════════════════════════════════════
//  START / STOP
// ══════════════════════════════════════════════════════
export function startPartner(showToast) {
  toast = showToast;
  stopPartner();
  const uid = store.user.uid;

  publishCode(uid);

  unsubs.push(onSnapshot(collection(db, 'users', uid, 'partners'), snap => {
    partners = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.since?.seconds || 0) - (a.since?.seconds || 0));
    if (partners.length && !store.profile?.hasPartner) {
      updateDoc(doc(db, 'users', uid), { hasPartner: true }).catch(() => {});
      store.profile = { ...store.profile, hasPartner: true };
    }
    if (!partners.some(p => p.id === selectedId)) selectedId = partners[0]?.id || '';
    renderPartnerSelect();
    watchPartner();
  }, err => console.error('partners', err)));

  unsubs.push(onSnapshot(collection(db, 'users', uid, 'nudges'), snap => {
    snap.docChanges().forEach(ch => {
      if (ch.type !== 'added') return;
      const n = ch.doc.data();
      const msg = t('nudgeReceived', { name: n.fromName || '?' });
      toast(msg, '👊');
      if (settings.notifications.nudges) notify(msg, '', 'nudge');
      deleteDoc(ch.doc.ref).catch(() => {});
    });
  }, err => console.error('nudges', err)));

  clearInterval(ticker);
  ticker = setInterval(renderStatus, 30000);
  renderChallengeForm();
  renderPartnerView();
}

export function stopPartner() {
  unsubs.forEach(u => u()); unsubs = [];
  pUnsubs.forEach(u => u()); pUnsubs = [];
  clearInterval(ticker); clearTimeout(retryTimer);
  partners = [];
  pData = { profile: null, tasks: [], sessions: [] };
  $('invite-code-text').textContent = '…';
  $('partner-code-input').value = '';
  $('connect-error').classList.add('hidden');
  renderPartnerSelect();
  $('partner-progress-section').classList.add('hidden');
  $('ch-partner-row').classList.add('hidden');
}

/** A code nobody can work out: 10 random characters, without look-alikes (0/O, 1/I). */
function randomCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return 'QUEST-' + [...crypto.getRandomValues(new Uint8Array(10))].map(n => abc[n % abc.length]).join('');
}

/** My invite code for this week. It is kept in weeklyNotes/invite, which only I can read,
 *  and stops working on Sunday (firestore.rules checks `expires`). fresh = replace it now. */
let codeWeek = '';
async function publishCode(uid, fresh = false) {
  const wk = codeWeek = getWeekKeyForDate(new Date());
  const mine = doc(db, 'users', uid, 'weeklyNotes', 'invite');
  try {
    const old = (await getDoc(mine)).data();
    if (store.user?.uid !== uid) return;          // signed out meanwhile
    if (!fresh && old?.weekKey === wk) { $('invite-code-text').textContent = old.code; return; }
    const code = randomCode();
    const expires = new Date();
    expires.setDate(expires.getDate() + 7 - expires.getDay());
    expires.setHours(0, 0, 0, 0);
    await setDoc(doc(db, 'inviteCodes', code), { uid, weekKey: wk, expires });
    await setDoc(mine, { code, weekKey: wk });
    if (store.user?.uid === uid) $('invite-code-text').textContent = code;
    if (old?.code) deleteDoc(doc(db, 'inviteCodes', old.code)).catch(() => {});
  } catch (e) { console.error('invite', e.code || e); }
  dropOldCodes(uid);
}

/** Before Dec 2026 the code was worked out from the account id, so anyone who had been a
 *  partner could work it out again. Delete those codes once. */
function dropOldCodes(uid) {
  const key = `wq_old_codes_gone_${uid}`;
  if (lsGet(key)) return;
  lsSet(key, '1');
  for (let back = 0; back <= 12; back++) {
    deleteDoc(doc(db, 'inviteCodes', generateInviteCode(uid, getWeekKeyForDate(new Date(), -back)))).catch(() => {});     // refused when there is none
  }
}

/** Midnight while the page is open: a new week needs a new code and this week's data. */
export function partnerNewDay() {
  if (!store.user) return;
  if (getWeekKeyForDate(new Date()) !== codeWeek) publishCode(store.user.uid);
  if (watchedWeek !== thisWeekId()) watchPartner();
  renderChallengeForm();
  renderPartnerView();
}

let retries = 0, retryTimer = null, watchedWeek = '';
function watchPartner(isRetry = false) {
  if (!isRetry) retries = 0;
  watchedWeek = thisWeekId();
  pUnsubs.forEach(u => u()); pUnsubs = [];
  pData = { profile: null, tasks: [], sessions: [] };
  if (!selectedId) { renderPartnerView(); return; }
  lsSet('wq_partner_sel', selectedId);
  const days = weekDays(0);
  const pid = selectedId;
  // Right after a partner connects, their half of the link can land a moment
  // after ours, so the first reads may be refused: retry a few times quietly.
  const onErr = err => {
    if (err?.code === 'permission-denied' && retries < 5 && selectedId === pid) {
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => { if (selectedId === pid) { retries++; watchPartner(true); } }, 2000);
      return;
    }
    console.error('partner watch', err.code || err);
  };
  pUnsubs.push(onSnapshot(doc(db, 'users', pid), snap => { pData.profile = snap.data() || null; renderPartnerView(); }, onErr));
  pUnsubs.push(onSnapshot(query(collection(db, 'users', pid, 'tasks'), where('dateKey', '>=', days[0]), where('dateKey', '<=', days[6])),
    snap => { pData.tasks = snap.docs.map(d => d.data()); renderPartnerView(); }, onErr));
  pUnsubs.push(onSnapshot(query(collection(db, 'users', pid, 'sessions'), where('dateKey', '>=', days[0]), where('dateKey', '<=', days[6])),
    snap => { pData.sessions = snap.docs.map(d => d.data()); renderPartnerView(); }, onErr));
}

// ══════════════════════════════════════════════════════
//  RENDER
// ══════════════════════════════════════════════════════
function renderPartnerSelect() {
  const wrap = $('partner-select-wrap'), sel = $('partner-select');
  wrap.classList.toggle('hidden', partners.length < 2);
  sel.innerHTML = partners.map(p => `<option value="${p.id}">${String(p.name || '?').replace(/</g, '&lt;')}</option>`).join('');
  sel.value = selectedId;
}

function renderStatus() {
  const el = $('partner-status');
  if (!el) return;
  const sn = pData.profile?.studyingNow;
  const left = sn?.until ? Math.ceil((sn.until - Date.now()) / 60000) : 0;
  if (left > 0) {
    el.textContent = t('studyingNow', { subj: sn.subject ? ` · ${sn.subject}` : '', min: left });
    el.classList.add('live');
  } else {
    el.textContent = t('notStudying');
    el.classList.remove('live');
  }
}

function renderBar(fillId, valId, val, target) {
  $(fillId).style.width = `${target ? Math.min(100, (val / target) * 100) : 0}%`;
  $(valId).textContent = target ? (val >= target ? `${t('chProgress', { val, target })} ${t('chWon')}` : t('chProgress', { val, target })) : t('noChallenge');
}

export function renderPartnerView() {
  if (!$('partner-progress-section')) return;
  const mine = weekTotals(store.tasks || [], store.sessions || []);

  // My challenge progress is shown even without a partner
  const myCh = store.profile?.challenge;
  const myChActive = myCh && myCh.week === thisWeekId() && myCh.target > 0;
  renderBar('ch-me-fill', 'ch-me-val', myChActive ? challengeValue(myCh, mine) : 0, myChActive ? myCh.target : 0);

  const pr = pData.profile;
  $('partner-progress-section').classList.toggle('hidden', !selectedId || !pr);
  $('ch-partner-row').classList.toggle('hidden', !pr);
  if (!selectedId || !pr) return;

  const name = pr.displayName || partners.find(p => p.id === selectedId)?.name || '?';
  const theirs = weekTotals(pData.tasks, pData.sessions);
  const lv = calcLevel(pr.totalXP || 0);
  $('partner-avatar').textContent = initials(name);
  $('partner-name').textContent = name;
  $('partner-level-label').textContent = `${t('level')} ${lv.level} — ${lv.name} · 🔥 ${pr.streak || 0}`;
  $('partner-xp').textContent = theirs.xp;
  $('partner-stars').textContent = theirs.stars;
  $('partner-tasks').textContent = theirs.done;
  $('partner-hours').textContent = theirs.hours;
  renderStatus();

  const first = s => (s || '').split(' ')[0];
  $('h2h-you-name').textContent = first(myName()) || t('you');
  $('h2h-partner-name').textContent = first(name);
  [['xp', mine.xp, theirs.xp], ['hrs', mine.hours, theirs.hours]].forEach(([k, a, b]) => {
    const total = a + b || 1;
    $(`h2h-you-${k}`).textContent = a;
    $(`h2h-partner-${k}`).textContent = b;
    $(`h2h-you-${k}-bar`).style.width = `${(a / total) * 100}%`;
    $(`h2h-partner-${k}-bar`).style.width = `${(b / total) * 100}%`;
  });

  const pCh = pr.challenge;
  // Their week may start on a different day, so accept a challenge set within the last 6 days
  const pActive = pCh && pCh.target > 0 && pCh.week >= addDays(todayISO(), -6);
  $('ch-partner-label').textContent = t('partnerChallenge', { name: first(name) }) + (pActive ? ` · ${typeLabel(pCh.type)}` : '');
  renderBar('ch-partner-fill', 'ch-partner-val', pActive ? challengeValue(pCh, theirs) : 0, pActive ? pCh.target : 0);
}

const typeLabel = type => t(type === 'xp' ? 'chXp' : type === 'tasks' ? 'chTasks' : 'chHours');

function renderChallengeForm() {
  const ch = store.profile?.challenge;
  if (ch && ch.week === thisWeekId()) {
    $('ch-type').value = ch.type;
    $('ch-target').value = ch.target;
  }
  $('ch-me-label').textContent = t('you') + (ch && ch.week === thisWeekId() ? ` · ${typeLabel(ch.type)}` : '');
}

// ══════════════════════════════════════════════════════
//  ACTIONS
// ══════════════════════════════════════════════════════
let connecting = false;
async function connect() {
  const code = $('partner-code-input').value.trim().toUpperCase();
  if (!code || connecting) return;
  connecting = true;
  try { await doConnect(code); } finally { connecting = false; }
}
async function doConnect(code) {
  const showErr = msg => { $('connect-error').textContent = msg; $('connect-error').classList.remove('hidden'); };
  $('connect-error').classList.add('hidden');
  const me = store.user;
  try {
    const snap = await getDoc(doc(db, 'inviteCodes', code));
    if (!snap.exists()) { showErr(t('invalidCode')); return; }
    const { uid: pid, weekKey } = snap.data();
    if (pid === me.uid) { showErr(t('ownCode')); return; }
    if (weekKey !== getWeekKeyForDate(new Date())) { showErr(t('oldCode')); return; }
    // 1) prove I know their code → they let me read their data
    await setDoc(doc(db, 'users', pid, 'partners', me.uid), { name: myName(), code, since: serverTimestamp() });
    const pSnap = await getDoc(doc(db, 'users', pid));
    if (!pSnap.exists()) { showErr(t('partnerNotFound')); return; }
    const pname = pSnap.data().displayName || '';
    // 2) and I let them read mine
    await setDoc(doc(db, 'users', me.uid, 'partners', pid), { name: pname, since: serverTimestamp() });
    selectedId = pid;
    $('partner-code-input').value = '';
    toast(t('connected', { name: pname }), '🤝');
  } catch (e) {
    showErr(t('connectFailed', { msg: e.message }));
  }
}

async function disconnect() {
  if (!selectedId) return;
  const pname = pData.profile?.displayName || partners.find(p => p.id === selectedId)?.name || '';
  if (!confirm(t('confirmDisconnect', { name: pname }))) return;
  const pid = selectedId, uid = store.user.uid;
  await Promise.allSettled([
    deleteDoc(doc(db, 'users', uid, 'partners', pid)),
    deleteDoc(doc(db, 'users', pid, 'partners', uid)),
  ]);
  publishCode(uid, true);        // they know my code: without a new one they could connect again
  lsDel('wq_partner_sel');
  toast(t('disconnected'), '👋');
}

async function nudge() {
  if (!selectedId) return;
  const key = 'wq_nudge_' + selectedId;
  const last = Number(lsGet(key) || 0);
  const wait = settings.partner.nudgeCooldownMin * 60000 - (Date.now() - last);
  if (wait > 0) { toast(t('nudgeCooldown', { min: Math.ceil(wait / 60000) }), '⏳'); return; }
  try {
    await addDoc(collection(db, 'users', selectedId, 'nudges'), { fromUid: store.user.uid, fromName: myName(), at: serverTimestamp() });
    lsSet(key, String(Date.now()));
    toast(t('nudgeSent', { name: pData.profile?.displayName || '' }), '👊');
  } catch (e) {
    toast(t('nudgeFailed'), '⚠️');
  }
}

async function saveChallenge() {
  const target = Number($('ch-target').value);
  if ($('ch-target').value === '' || !Number.isFinite(target) || target < 0 || target > 100000) {
    toast(t('invalidNumber', { field: t('chTarget'), min: 0, max: 100000 }), '⚠️'); return;
  }
  const challenge = { week: thisWeekId(), type: $('ch-type').value, target };
  try {
    await updateDoc(doc(db, 'users', store.user.uid), { challenge });
    store.profile = { ...store.profile, challenge };
    renderChallengeForm();
    renderPartnerView();
    toast(t('chSaved'), '🏁');
  } catch (e) { toast(t('saveFailed', { msg: e.message }), '⚠️'); }
}

let uiReady = false;
export function initPartnerUI() {
  if (uiReady) return;
  uiReady = true;
  $('copy-code-btn').addEventListener('click', async () => {
    const code = $('invite-code-text').textContent.trim();
    try {
      await navigator.clipboard.writeText(code);
    } catch (e) {
      // Older browsers / non-secure pages: copy through a hidden text box
      const ta = Object.assign(document.createElement('textarea'), { value: code });
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (!ok) { toast(t('copyFailed', { code }), '📋'); return; }
    }
    toast(t('codeCopied'), '📋');
  });
  $('partner-code-input').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); connect(); } });
  $('connect-partner-btn').addEventListener('click', connect);
  $('disconnect-partner-btn').addEventListener('click', disconnect);
  $('nudge-btn').addEventListener('click', nudge);
  $('save-challenge').addEventListener('click', saveChallenge);
  $('partner-select').addEventListener('change', e => { selectedId = e.target.value; watchPartner(); });
  ['tasks', 'sessions', 'profile'].forEach(evt => on(evt, renderPartnerView));
  on('settings', () => { renderPartnerView(); renderChallengeForm(); });
}
