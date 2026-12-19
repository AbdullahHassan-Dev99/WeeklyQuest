// ─── admin.js ─────────────────────────────────────────
// Owner-only admin page: list users, give roles, kick (ban) and unban,
// send a password-reset email. Opened by clicking the WeeklyQuest name.
//
// Passwords are never visible: Firebase stores only a one-way hash, so
// no one (not even the owner) can read them. "Reset password" emails the
// user a link to choose a new one instead.
//
// A kick is enforced by firestore.rules: a banned user can no longer
// read or write any data, and the app signs them out.
import { auth, db } from './firebase-config.js';
import { sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc, collection, getDoc, getDocs, setDoc, onSnapshot, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { store } from './store.js';
import { t, locale } from './i18n.js';

// Keep in sync with isSiteOwner() in firestore.rules
export const OWNER_EMAIL = '019abdullahhassan@gmail.com';
export const ROLES = ['member', 'moderator', 'admin'];
export const isSiteOwner = user => (user?.email || '').trim().toLowerCase() === OWNER_EMAIL;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
let toast = () => {};
let users = [];      // [{ uid, displayName, email, createdAt, totalXP, level, role, banned }]
let loaded = false;

// ══════════════════════════════════════════════════════
//  BAN CHECK (every user)
// ══════════════════════════════════════════════════════
/** True if this account was kicked. Missing doc or no access = not banned. */
export async function isBanned(user) {
  if (!user || isSiteOwner(user)) return false;
  try {
    const snap = await getDoc(doc(db, 'roles', user.uid));
    return snap.exists() && snap.data().banned === true;
  } catch (e) { return false; }
}

let roleUnsub = null;
/** Watch my own role doc; call onBanned() as soon as the owner kicks me. */
export function watchMyRole(user, onBanned) {
  stopRoleWatch();
  if (!user || isSiteOwner(user)) { store.role = 'owner'; return; }
  roleUnsub = onSnapshot(doc(db, 'roles', user.uid), snap => {
    const r = snap.exists() ? snap.data() : {};
    store.role = r.role || 'member';
    if (r.banned === true) onBanned();
  }, () => {});
}
export function stopRoleWatch() { if (roleUnsub) { roleUnsub(); roleUnsub = null; } }

// ══════════════════════════════════════════════════════
//  ADMIN PAGE (owner only)
// ══════════════════════════════════════════════════════
export function openAdmin() {
  if (!isSiteOwner(store.user)) return;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  $('tab-admin-panel').classList.add('active');
  window.scrollTo({ top: 0 });
  loadUsers();
}

async function loadUsers() {
  $('admin-error').classList.add('hidden');
  $('admin-loading').classList.remove('hidden');
  try {
    const [uSnap, rSnap] = await Promise.all([getDocs(collection(db, 'users')), getDocs(collection(db, 'roles'))]);
    const roles = {};
    rSnap.docs.forEach(d => { roles[d.id] = d.data(); });
    users = uSnap.docs.map(d => {
      const p = d.data(), r = roles[d.id] || {};
      return {
        uid: d.id, displayName: p.displayName || '', email: p.email || '',
        createdAt: p.createdAt?.toDate ? p.createdAt.toDate() : null,
        totalXP: p.totalXP || 0, level: p.level || 1,
        role: isSiteOwner({ email: p.email }) || (d.id === store.user?.uid && isSiteOwner(store.user)) ? 'owner' : (r.role || 'member'),
        banned: r.banned === true,
      };
    }).sort((a, b) => (a.role === 'owner' ? -1 : b.role === 'owner' ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0));
    loaded = true;
    render();
  } catch (e) {
    console.error('admin', e);
    $('admin-error').textContent = e.code === 'permission-denied' ? t('adminNoAccess') : t('saveFailed', { msg: e.message });
    $('admin-error').classList.remove('hidden');
  } finally {
    $('admin-loading').classList.add('hidden');
  }
}

function render() {
  const q = ($('admin-search').value || '').trim().toLowerCase();
  const list = users.filter(u => !q || u.displayName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  const banned = users.filter(u => u.banned).length;
  $('admin-count').textContent = t('adminCount', { n: users.length, b: banned });
  const tbody = $('admin-tbody');
  tbody.innerHTML = '';
  $('admin-empty').classList.toggle('hidden', list.length > 0 || !loaded);
  list.forEach(u => {
    const tr = document.createElement('tr');
    if (u.banned) tr.className = 'is-banned';
    const owner = u.role === 'owner';
    const joined = u.createdAt ? u.createdAt.toLocaleDateString(locale(), { year: 'numeric', month: 'short', day: 'numeric' }) : '—';
    tr.innerHTML = `
      <td><div class="adm-user"><span class="adm-name">${esc(u.displayName || '—')}</span>${u.uid === store.user?.uid ? `<span class="adm-you">${esc(t('you'))}</span>` : ''}</div></td>
      <td class="adm-email" dir="ltr">${esc(u.email || '—')}</td>
      <td class="adm-pass" title="${esc(t('adminPassHint'))}">••••••••</td>
      <td>${esc(joined)}</td>
      <td dir="ltr">Lv ${u.level} · ${u.totalXP} XP</td>
      <td>${owner ? `<span class="adm-role owner">${esc(t('roleOwner'))}</span>`
        : `<select class="select-field adm-role-sel" aria-label="${esc(t('adminRole'))}">${ROLES.map(r => `<option value="${r}" ${r === u.role ? 'selected' : ''}>${esc(t('role_' + r))}</option>`).join('')}</select>`}</td>
      <td>${u.banned ? `<span class="adm-status banned">${esc(t('adminBanned'))}</span>` : `<span class="adm-status ok">${esc(t('adminActive'))}</span>`}</td>
      <td class="adm-actions">${owner ? '' : `
        <button class="btn btn-outline btn-sm adm-reset" title="${esc(t('adminResetHint'))}">${esc(t('adminReset'))}</button>
        ${u.banned
          ? `<button class="btn btn-outline btn-sm adm-unban">${esc(t('adminUnban'))}</button>`
          : `<button class="btn btn-sm adm-kick">${esc(t('adminKick'))}</button>`}`}
      </td>`;
    if (!owner) {
      tr.querySelector('.adm-role-sel').addEventListener('change', e => setRole(u, e.target.value, e.target));
      tr.querySelector('.adm-reset').addEventListener('click', () => resetPassword(u));
      tr.querySelector('.adm-kick')?.addEventListener('click', () => setBanned(u, true));
      tr.querySelector('.adm-unban')?.addEventListener('click', () => setBanned(u, false));
    }
    tbody.appendChild(tr);
  });
}

async function setRole(u, role, sel) {
  const prev = u.role;
  try {
    await setDoc(doc(db, 'roles', u.uid), { role, updatedAt: serverTimestamp() }, { merge: true });
    u.role = role;
    toast(t('adminRoleSaved', { name: u.displayName || u.email, role: t('role_' + role) }), '✓');
  } catch (e) {
    sel.value = prev;
    toast(t('saveFailed', { msg: e.message }), '⚠️');
  }
}

async function setBanned(u, banned) {
  const name = u.displayName || u.email;
  if (!confirm(t(banned ? 'adminKickConfirm' : 'adminUnbanConfirm', { name }))) return;
  try {
    await setDoc(doc(db, 'roles', u.uid), { banned, updatedAt: serverTimestamp(), ...(banned ? { bannedAt: serverTimestamp() } : {}) }, { merge: true });
    u.banned = banned;
    render();
    toast(t(banned ? 'adminKicked' : 'adminUnbanned', { name }), banned ? '⛔' : '✓');
  } catch (e) { toast(t('saveFailed', { msg: e.message }), '⚠️'); }
}

async function resetPassword(u) {
  if (!u.email) return;
  if (!confirm(t('adminResetConfirm', { email: u.email }))) return;
  try {
    await sendPasswordResetEmail(auth, u.email);
    toast(t('adminResetSent', { email: u.email }), '✉️');
  } catch (e) { toast(t('saveFailed', { msg: e.message }), '⚠️'); }
}

let wired = false;
export function initAdmin(showToast) {
  toast = showToast;
  const brand = $('topbar-brand-btn');
  const owner = isSiteOwner(store.user);
  brand.classList.toggle('is-admin', owner);
  brand.title = owner ? t('adminOpen') : '';
  if (wired) return;
  wired = true;
  brand.addEventListener('click', () => { if (isSiteOwner(store.user)) openAdmin(); });
  $('admin-search').addEventListener('input', render);
  $('admin-refresh').addEventListener('click', loadUsers);
  $('admin-back').addEventListener('click', () => document.querySelector('.tab-btn[data-tab="schedule"]')?.click());
}
