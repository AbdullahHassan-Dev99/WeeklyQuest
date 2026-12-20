// ─── notify.js ────────────────────────────────────────
// Browser notifications, the timer beep, and the reminder loop
// (task starting soon, daily study goal, exam countdown).
// Reminders run while the app is open: there is no push server.
import { store } from './store.js';
import { settings } from './settings.js';
import { t } from './i18n.js';
import { todayISO, toISODate, daysUntil } from './dates.js';

let swReg = null;
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').then(r => { swReg = r; }).catch(() => {});
}

export const notifSupported = () => 'Notification' in window;

export async function requestNotifPermission() {
  if (!notifSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  return Notification.requestPermission();
}

export function notify(title, body = '', tag = 'wq') {
  if (!settings.notifications.enabled || !notifSupported() || Notification.permission !== 'granted') return;
  const opts = { body, tag, icon: 'icon.svg', badge: 'icon.svg' };
  try {
    if (swReg?.showNotification) swReg.showNotification(title, opts);
    else new Notification(title, opts);
  } catch (e) { console.warn('notify failed', e); }
}

let audioCtx = null;
export function beep() {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach(offset => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, audioCtx.currentTime + offset);
      g.gain.exponentialRampToValueAtTime(0.25, audioCtx.currentTime + offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + offset + 0.25);
      o.connect(g).connect(audioCtx.destination);
      o.start(audioCtx.currentTime + offset); o.stop(audioCtx.currentTime + offset + 0.3);
    });
  } catch (e) {}
}

// Remember which reminders already fired today so they fire once
function sentSet() {
  const key = 'wq_notified_' + todayISO();
  let s;
  try { s = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { s = []; }
  return { has: id => s.includes(id), add: id => { s.push(id); localStorage.setItem(key, JSON.stringify(s)); } };
}

function checkReminders() {
  const n = settings.notifications;
  if (!n.enabled || !store.user || !notifSupported() || Notification.permission !== 'granted') return;
  const sent = sentSet();
  const now = new Date();
  const today = todayISO();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  // Tasks starting soon
  if (n.taskLeadMin > 0) {
    for (const tk of store.tasks) {
      if (tk.done || !tk.startTime || toISODate(tk.dateKey) !== today) continue;
      const [h, m] = tk.startTime.split(':').map(Number);
      const diff = h * 60 + m - nowMin;
      const id = 'task_' + tk.id + '_' + tk.startTime;
      if (diff >= 0 && diff <= n.taskLeadMin && !sent.has(id)) {
        sent.add(id);
        notify(t('nTaskSoon', { name: tk.name, min: diff }), '', id);
      }
    }
  }

  // Daily study reminder
  if (n.dailyReminder && !sent.has('daily')) {
    const [h, m] = (n.dailyReminderTime || '20:00').split(':').map(Number);
    if (nowMin >= h * 60 + m) {
      sent.add('daily');
      const goal = Math.round(settings.pomodoro.dailyGoalHours * 60);
      const min = store.sessions.filter(s => s.dateKey === today).reduce((a, s) => a + (Number(s.minutes) || 0), 0);
      if (min < goal) notify(t('nDaily', { min, goal }), '', 'daily');
    }
  }

  // Exam countdown
  if (n.exams) {
    for (const e of store.exams) {
      const d = daysUntil(e.date);
      const id = 'exam_' + e.id;
      if (sent.has(id)) continue;
      if (d === 0) { sent.add(id); notify(t('nExamToday', { title: e.title }), '', id); }
      else if (settings.exams.remindDays.includes(d)) { sent.add(id); notify(t('nExam', { title: e.title, n: d }), '', id); }
    }
  }
}

let loop = null;
export function startReminderLoop() {
  clearInterval(loop);
  setTimeout(checkReminders, 3000);
  loop = setInterval(checkReminders, 30000);
}
export function stopReminderLoop() { clearInterval(loop); }

// ── "Install app": Chrome / Edge offer to install the site as a laptop/phone app ──
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installEvt = e;
  document.getElementById('install-btn')?.classList.remove('hidden');
});
window.addEventListener('appinstalled', () => { installEvt = null; document.getElementById('install-btn')?.classList.add('hidden'); });
document.addEventListener('click', async e => {
  if (!e.target.closest?.('#install-btn') || !installEvt) return;
  const ev = installEvt; installEvt = null;
  document.getElementById('install-btn')?.classList.add('hidden');
  ev.prompt();
  try { await ev.userChoice; } catch (x) {}
});
