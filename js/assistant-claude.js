// ─── assistant-claude.js ──────────────────────────────
// Optional: let Claude answer in the assistant panel. The chat goes to the
// user's own Cloudflare Worker (worker/), which holds the API key and calls
// Claude. Claude asks for actions through tools, and they run here, on the
// same store.api / store.study the rest of the UI uses. If the worker can't
// be reached, assistant.js falls back to the built-in rule-based helper.
import { auth } from './firebase-config.js';
import { store } from './store.js';
import { settings, saveSettings, calcLevel } from './settings.js';
import { getLang } from './i18n.js';
import { toISODate, todayISO, addDays, daysUntil, parseISODate, startOfWeek } from './dates.js';
import { minutesOn, minutesInDays, computeStreak } from './study.js';
import { toContent } from './ai-files.js';
import { makePdf, downloadUrl } from './ai-pdf.js';
let made = [];                       // PDFs made during the current turn

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));

const MAX_ROUNDS = 8;                    // tool rounds per message
const IDLE_RESET_MS = 6 * 3600 * 1000;   // a new chat after 6 quiet hours
const MAX_CHARS = 300_000;               // restart a chat that grows past this
const MAX_MESSAGES = 120;                // …or has this many messages (the worker takes 160)

// ── Texts ──
const TX = {
  ar: {
    hello: 'أهلاً {name} 👋 أنا المساعد الذكي بتاع الموقع. اتكلم معايا عادي: أضيفلك مهام، أنظملك يومك، أشغل التايمر، أو نذاكر سوا.',
    undo: 'تراجع', undid: '↩️ رجّعت اللي اتعمل.',
    refused: 'معلش، مش هقدر أساعد في دي. جرب تسألني بطريقة تانية.',
    stopped: '⏹️ وقفت.', stoppedDid: '⏹️ وقفت. اللي اتعمل قبل ما توقف:',
    empty: 'تمام 👍', doneNoText: 'تمام، خلصت ✅',
    tooManySteps: 'الطلب ده محتاج خطوات كتير، وقفت عند هنا. قولي أكمل لو عايز.',
    fallback: '⚠️ {why}. هرد عليك بالمساعد العادي.',
    halfDone: '⚠️ {why}. اللي اتعمل لحد دلوقتي اتحفظ.',
    why: {
      network: 'مش قادر أوصل للمساعد الذكي (النت أو رابط السيرفر)',
      timeout: 'المساعد الذكي اتأخر في الرد',
      auth: 'محتاج تسجل دخول تاني',
      forbidden: 'الحساب ده مش متضاف في ALLOWED_EMAILS على السيرفر',
      not_configured: 'السيرفر لسه مش متظبط: ALLOWED_EMAILS فاضي',
      config: 'السيرفر لسه مش متظبط: {msg}',
      origin: 'رابط الموقع ده مش متضاف في ALLOWED_ORIGINS على السيرفر',
      rate: 'رسايل كتير ورا بعض، استنى دقيقة',
      too_long: 'المحادثة طولت أوي، امسحها وابدأ من جديد',
      anthropic: 'الـ AI رجّع خطأ: {msg}',
      provider: 'الـ AI رجّع خطأ: {msg}',
      other: 'حصلت مشكلة: {msg}',
    },
  },
  en: {
    hello: 'Hi {name} 👋 I\'m the app\'s AI assistant. Just talk to me: I can add tasks, plan your day, run the timer, or study with you.',
    undo: 'Undo', undid: '↩️ Undone.',
    refused: 'Sorry, I can\'t help with that one. Try asking another way.',
    stopped: '⏹️ Stopped.', stoppedDid: '⏹️ Stopped. Done before you stopped:',
    empty: 'OK 👍', doneNoText: 'Done ✅',
    tooManySteps: 'That needs a lot of steps, so I stopped here. Say "continue" if you want me to go on.',
    fallback: '⚠️ {why}. Answering with the basic assistant.',
    halfDone: '⚠️ {why}. What was done so far is saved.',
    why: {
      network: 'Can\'t reach the AI assistant (internet or the worker link)',
      timeout: 'The AI took too long to answer',
      auth: 'Please sign in again',
      forbidden: 'This account isn\'t in ALLOWED_EMAILS on the worker',
      not_configured: 'The worker isn\'t set up yet: ALLOWED_EMAILS is empty',
      config: 'The worker isn\'t set up yet: {msg}',
      origin: 'This site isn\'t in ALLOWED_ORIGINS on the worker',
      rate: 'Too many messages in a row, wait a minute',
      too_long: 'This chat got too long; clear it and start again',
      anthropic: 'The AI returned an error: {msg}',
      provider: 'The AI returned an error: {msg}',
      other: 'Something went wrong: {msg}',
    },
  },
};
const lang = () => (getLang() === 'ar' ? 'ar' : 'en');
const fill = (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
export const claudeText = (L, key, v) => fill(TX[L === 'ar' ? 'ar' : 'en'][key] || '', v);

// ── Is Claude switched on? ──
// The site's own AI worker; a link in Settings (if any) replaces it
const DEFAULT_WORKER = 'https://weeklyquest-claude.019abdullahhassan.workers.dev';
export function workerUrl() {
  const u = String(settings.assistant?.claudeUrl || '').trim() || DEFAULT_WORKER;
  return /^https:\/\/\S+$/i.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/\S*)?$/i.test(u) ? u : '';
}
export const claudeReady = () => !!(settings.assistant?.claude && workerUrl() && store.user);

// ══════════════════════════════════════════════════════
//  CONVERSATION
// ══════════════════════════════════════════════════════
let convo = [];          // Messages API history, replayed exactly as sent and received
let ids = newIds();      // short refs (t12, s3, e2) ↔ Firestore ids, stable for the chat
let lastAt = 0;
let carry = '';          // recap of a chat that was restarted for length
let note = '';           // something to tell Claude with the next message (e.g. "undo pressed")

function newIds() { return { toRef: new Map(), toId: new Map(), n: { t: 0, s: 0, e: 0 } }; }
function refOf(kind, id) {
  const key = kind + ':' + id;
  let r = ids.toRef.get(key);
  if (!r) { r = kind + (++ids.n[kind]); ids.toRef.set(key, r); ids.toId.set(r, id); }
  return r;
}
function repoint(ref, kind, id) { ids.toId.set(ref, id); ids.toRef.set(kind + ':' + id, ref); }
const idOf = (kind, ref) => {
  const r = String(ref ?? '').trim().toLowerCase();
  return r.startsWith(kind) && ids.toId.has(r) ? ids.toId.get(r) : null;
};

function pdfLinks() {
  return made.map(f => `<a class="ai-pdf-link" dir="ltr" href="${f.url}" download="${esc(f.name)}">⬇️ ${esc(f.name)} <small>(${f.pages} ${f.pages === 1 ? 'page' : 'pages'})</small></a>`).join('');
}
export function resetClaude() { convo = []; ids = newIds(); carry = ''; note = ''; }
/** For chat history: the AI's side of the chat, and putting an old chat back. */
export function getChatState() {
  return { convo, carry, ids: { toRef: [...ids.toRef], toId: [...ids.toId], n: ids.n } };
}
export function setChatState(st) {
  convo = Array.isArray(st?.convo) ? st.convo : [];
  carry = st?.carry || ''; note = '';
  ids = newIds();
  if (st?.ids) { ids.toRef = new Map(st.ids.toRef || []); ids.toId = new Map(st.ids.toId || []); ids.n = { t: 0, s: 0, e: 0, ...(st.ids.n || {}) }; }
}

/** Restart a long chat, carrying a short recap of its last messages. */
function compact() {
  const lines = [];
  for (const m of convo) {
    const txt = m.content.filter(b => b.type === 'text' && !/^<(app_state|earlier_chat|app_note)>/.test(b.text)).map(b => b.text).join(' ');
    if (txt) lines.push((m.role === 'user' ? 'User: ' : 'You: ') + clip(txt, 300));
  }
  carry = `<earlier_chat>\nThe chat got long, so it was restarted. Its last messages, for context:\n${lines.slice(-12).join('\n')}\n</earlier_chat>`;
  convo = [];
}

/**
 * One user message: ask Claude, run the tools it asks for, show its reply.
 * Returns { ok: true } when Claude answered (or something already changed),
 * or { ok: false, error } so the caller can fall back to the basic assistant.
 */
export async function claudeTurn(text, ui, files = []) {
  const L = ui.lang || lang();
  if (convo.length && Date.now() - lastAt > IDLE_RESET_MS) resetClaude();
  if (convo.length > MAX_MESSAGES || JSON.stringify(convo).length > MAX_CHARS) compact();
  const base = convo.length;
  const extra = [];
  if (carry) extra.push({ type: 'text', text: carry });
  if (note) extra.push({ type: 'text', text: `<app_note>${note}</app_note>` });
  const fileBlocks = toContent(files);
  const said = text || (files.length ? '(Look at the attached file(s).)' : '');
  convo.push({ role: 'user', content: [...extra, { type: 'text', text: appState() }, ...fileBlocks, { type: 'text', text: said }] });
  const undo = [];
  let ran = 0;
  made = [];
  stopped = false;
  // Big job → the worker uses a stronger model. Follow-ups like "يلا" / "كلو" keep it on while files are in this chat.
  const bigWords = /pdf|بي ?دي ?اف|ملف|ملخص|شيت|study ?pack|summary|sheet|mock|exam|امتحان|quiz|rules|قواعد|شرح|explain|lecture|محاضر/i;
  const hasFiles = convo.some(m => Array.isArray(m.content) && m.content.some(b => (b.type === 'text' && /^(<file |\[an image the user sent)/.test(b.text || '')) || b.type === 'image'));
  deep = files.length > 0 || bigWords.test(text) || (hasFiles && text.length < 40);
  const stopTyping = ui.typing();
  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const res = await callWorker(convo);
      carry = ''; note = '';
      const content = Array.isArray(res.content) ? res.content : [];
      if (res.stop_reason === 'refusal') {
        convo.length = base;           // drop the declined turn (a trailing cut keeps the history valid)
        ui.reply(esc(claudeText(L, 'refused')), undoButtons(undo, L));
        return { ok: true };
      }
      const calls = content.filter(b => b.type === 'tool_use');
      // Cut off mid tool call: drop the unfinished call so no tool_use is left without a result
      convo.push({ role: 'assistant', content: res.stop_reason === 'max_tokens' ? content.filter(b => b.type !== 'tool_use') : content });
      if (res.stop_reason === 'tool_use' && calls.length) {
        const results = [];
        for (const c of calls) { if (stopped) throw new ClaudeError('stopped', 'stopped'); results.push(await runTool(c, undo)); ran++; }
        convo.push({ role: 'user', content: results });
        continue;
      }
      let out = content.filter(b => b.type === 'text').map(b => b.text).join('\n\n').trim();
      if (res.stop_reason === 'max_tokens') out += out ? ' …' : '…';
      ui.reply((out ? md(out) : esc(claudeText(L, ran ? 'doneNoText' : 'empty'))) + pdfLinks(), undoButtons(undo, L));
      return { ok: true };
    }
    ui.reply(esc(claudeText(L, 'tooManySteps')), undoButtons(undo, L));
    return { ok: true };
  } catch (error) {
    convo.length = base;               // forget the unfinished turn
    if (error?.kind === 'stopped') {
      ui.reply(esc(claudeText(L, ran ? 'stoppedDid' : 'stopped')) + pdfLinks(), undoButtons(undo, L));
      return { ok: true, stopped: true };
    }
    if (error?.kind === 'too_long') resetClaude();
    if (ran) {                         // things already changed: don't run it again with the basic assistant
      ui.reply(esc(claudeText(L, 'halfDone', { why: whyText(error, L) })) + pdfLinks(), undoButtons(undo, L));
      return { ok: true };
    }
    return { ok: false, error };
  } finally {
    stopTyping();
    lastAt = Date.now();
    // Pictures are big: after this turn, keep only a note that one was sent
    if (convo[base]) convo[base].content = convo[base].content.map(b => b.type === 'image' ? { type: 'text', text: '[an image the user sent earlier]' } : b);
    // A PDF's full text is big too: keep its title and a short start
    for (const m of convo.slice(base)) for (const b of m.content) {
      if (b.type === 'tool_use' && b.name === 'make_pdf' && b.input?.content?.length > 1500) b.input = { ...b.input, content: b.input.content.slice(0, 1200) + '\n…[rest of the PDF text omitted]' };
    }
  }
}

export function whyText(e, L = lang()) {
  const W = TX[L === 'ar' ? 'ar' : 'en'].why;
  const msg = clip(e?.message || '', 200);
  return fill(W[e?.kind] || W.other, { msg });
}

function undoButtons(undo, L) {
  if (!undo.length) return [];
  return [{ label: '↩️ ' + claudeText(L, 'undo'), run: async () => {
    for (const f of undo.slice().reverse()) await f();
    note = 'The user pressed Undo on your last reply, so the changes you made in it were reverted.';
    return claudeText(L, 'undid');
  } }];
}

// ── Talking to the worker ──
class ClaudeError extends Error {
  constructor(kind, message, extra = {}) { super(message); this.kind = kind; Object.assign(this, extra); }
}

let current = null, stopped = false;  // the request in flight, and whether the user pressed Stop
/** The Stop button: cancel the answer being written. */
export function stopClaude() { stopped = true; current?.abort(); }
export const wasStopped = () => stopped;
let deep = false;                    // this turn is a big job (files / PDF / study material)
async function callWorker(messages, retried = false) {
  const url = workerUrl();
  const user = auth.currentUser;
  if (!url) throw new ClaudeError('config', 'no worker link');
  if (!user) throw new ClaudeError('auth', 'signed out');
  const token = await user.getIdToken(retried);
  if (stopped) throw new ClaudeError('stopped', 'stopped');
  const ctrl = new AbortController();
  current = ctrl;
  const timer = setTimeout(() => ctrl.abort(), 150_000);
  let r;
  try {
    r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ messages, deep }),
      signal: ctrl.signal,
    });
  } catch (e) {
    throw new ClaudeError(stopped ? 'stopped' : ctrl.signal.aborted ? 'timeout' : 'network', e.message);
  } finally { clearTimeout(timer); }
  let data = null;
  try { data = await r.json(); } catch (e) { if (stopped) throw new ClaudeError('stopped', 'stopped'); }
  finally { if (current === ctrl) current = null; }
  if (stopped) throw new ClaudeError('stopped', 'stopped');
  if (r.status === 401 && !retried) return callWorker(messages, true);   // token may have just expired
  if (!r.ok || !data || data.error) {
    const er = data?.error || {};
    throw new ClaudeError(er.type || 'other', er.message || `HTTP ${r.status}`, { status: er.status || r.status });
  }
  return data;
}

// ══════════════════════════════════════════════════════
//  WHAT CLAUDE SEES: the app's state, added to each message
// ══════════════════════════════════════════════════════
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEK_START = { 6: 'saturday', 0: 'sunday', 1: 'monday' };
const dayName = iso => DAYS[parseISODate(iso).getDay()];
const clip = (s, n) => { const t = String(s ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const pad = n => String(n).padStart(2, '0');
const findTask = id => (store.tasks || []).find(x => x.id === id) || null;
const subjectName = id => (store.categories || []).find(c => c.id === id)?.name || '';
const subjectLabel = id => { const n = subjectName(id); return n ? `${refOf('s', id)} ${clip(n, 40)}` : ''; };
const byDateTime = (a, b) => (toISODate(a.dateKey) + (a.startTime || '99')).localeCompare(toISODate(b.dateKey) + (b.startTime || '99'));

function taskRow(t) {
  const d = toISODate(t.dateKey);
  const parts = [refOf('t', t.id), `${d} ${dayName(d)}`, t.startTime ? t.startTime + (t.endTime ? '-' + t.endTime : '') : 'no time', clip(t.name, 80), t.priority || 'medium'];
  const s = t.categoryId && subjectLabel(t.categoryId);
  if (s) parts.push('subject ' + s);
  parts.push(t.done ? 'DONE' : 'pending');
  if (t.notes) parts.push('notes: ' + clip(t.notes, 100));
  const n = (t.attachments || []).length;
  if (n) parts.push(`${n} attachment(s)`);
  return parts.join(' | ');
}

function timerText() {
  const s = store.study?.state?.();
  if (!s || s.status === 'idle') return 'idle';
  const what = s.mode === 'focus' ? 'focus session' : s.mode === 'long' ? 'long break' : 'short break';
  const left = Math.max(0, Math.round((s.remainingMs || 0) / 1000));
  const task = s.taskId && findTask(s.taskId);
  const on = task ? ` on ${refOf('t', task.id)} ${clip(task.name, 40)}` : s.subjectId && subjectName(s.subjectId) ? ` for ${subjectLabel(s.subjectId)}` : '';
  return `${what} ${s.status}${on}, ${Math.floor(left / 60)}:${pad(left % 60)} left`;
}

function examTitle(e) { return e.title || subjectName(e.subjectId) || 'exam'; }

function appState() {
  const now = new Date(), today = todayISO();
  const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } })();
  const P = settings.pomodoro, S = settings.streak, X = settings.xp;
  const xp = store.profile?.totalXP || 0, lv = calcLevel(xp), st = computeStreak();
  const week = Array.from({ length: 7 }, (_, i) => addDays(toISODate(startOfWeek(today)), i));
  const name = (store.profile?.displayName || store.user?.displayName || '').split(' ')[0];
  const subjects = (store.categories || []).map(c => `${refOf('s', c.id)} ${clip(c.name, 40)}`);
  const exams = (store.exams || []).filter(e => daysUntil(e.date) >= 0).slice(0, 8).map(e => {
    const d = daysUntil(e.date);
    return `${refOf('e', e.id)} "${clip(examTitle(e), 60)}" ${e.date} ${dayName(e.date)}${e.time ? ' ' + e.time : ''}${e.subjectId && subjectName(e.subjectId) ? ' · subject ' + subjectLabel(e.subjectId) : ''} · ${d === 0 ? 'today' : `in ${d} day(s)`}`;
  });
  const end = addDays(today, 7), from = addDays(today, -14);
  const all = (store.tasks || []).filter(t => { const d = toISODate(t.dateKey); return (d >= today && d <= end) || (d >= from && d < today && !t.done); }).sort(byDateTime);
  const shown = all.slice(0, 60);
  return [
    '<app_state>',
    `now: ${dayName(today)} ${today} ${pad(now.getHours())}:${pad(now.getMinutes())}${tz ? ` (${tz})` : ''}`,
    `user: ${clip(name, 30) || 'unknown'} · app language: ${getLang()} · week starts on ${WEEK_START[settings.weekStart] || 'sunday'}`,
    `xp ${xp} · level ${lv.level}${lv.name ? ` (${lv.name})` : ''} · streak ${st.streak} day(s), best ${Math.max(st.best, store.profile?.bestStreak || 0)}, today counts: ${st.todayCounts ? 'yes' : 'not yet'}, ${st.freezesLeft} freeze(s) left this week`,
    `xp per priority: low ${X.low}, medium ${X.medium}, high ${X.high}, critical ${X.critical}; full focus session ${P.xpPerSession}`,
    `streak rule: a day counts with ${S.minTasks} task(s) done or ${S.minMinutes} min studied`,
    `timer: ${timerText()} · focus ${P.focus} min, short break ${P.shortBreak}, long break ${P.longBreak} every ${P.longEvery} sessions`,
    `studied: today ${minutesOn(today)} min (daily goal ${P.dailyGoalHours} h) · this week ${minutesInDays(week)} min`,
    `subjects: ${subjects.join(' · ') || 'none'}`,
    `your name: ${String(settings.assistant?.name || '').trim() ? clip(settings.assistant.name, 40) : 'none yet (the user may give you one)'}`,
    `memory (things the user told you to remember, from any chat): ${memList().length ? '\n' + memList().map((m, i) => `m${i + 1} ${clip(m.text, 300)} (saved ${m.at || '?'})`).join('\n') : 'empty'}`,
    `saved commands: ${skillsList().length ? '\n' + skillsList().map((k, i) => `k${i + 1} "${clip(k.name, 60)}" · when the user says: ${k.triggers.map(t => `"${clip(t, 60)}"`).join(' / ')} · do: ${clip(k.steps, 1200)}`).join('\n') : 'none'}`,
    `upcoming exams: ${exams.length ? '\n' + exams.join('\n') : 'none'}`,
    `tasks (pending ones from the last 14 days, and all from today to ${end}):`,
    shown.length ? shown.map(taskRow).join('\n') : 'none',
    all.length > shown.length ? `(${all.length - shown.length} more: use list_tasks)` : '',
    '</app_state>',
  ].filter(Boolean).join('\n');
}

// ══════════════════════════════════════════════════════
//  TOOLS (names and schemas live in worker/src/prompt.js)
// ══════════════════════════════════════════════════════
class ToolError extends Error {}

// Saved commands ("skills"): kept in the user's settings so they sync across devices
const skillsList = () => (Array.isArray(settings.assistant?.skills) ? settings.assistant.skills : [])
  .filter(k => k && k.name && Array.isArray(k.triggers) && k.steps);
async function saveSkills(list) {
  const next = JSON.parse(JSON.stringify(settings));
  next.assistant.skills = list;
  await saveSettings(next);        // an empty list falls back to the default, which is empty too
}
// Memory: facts the user asked the assistant to remember, kept in settings (synced to every device, every chat)
const memList = () => (Array.isArray(settings.assistant?.memory) ? settings.assistant.memory : []).filter(m => m && m.text);
async function saveMem(list) {
  const next = JSON.parse(JSON.stringify(settings));
  next.assistant.memory = list;
  await saveSettings(next);
}
// Used by the "/" menu in the chat box
export const getSkills = () => skillsList();
export async function putSkill(k, oldName) {
  const list = skillsList().slice();
  const name = String(k.name || '').trim().slice(0, 60);
  const triggers = (k.triggers || []).map(t => String(t || '').trim().slice(0, 80)).filter(Boolean).slice(0, 6);
  const steps = String(k.steps || '').trim().slice(0, 1500);
  if (!name || !steps) throw new Error('missing');
  const i = list.findIndex(x => nrm(x.name) === nrm(oldName || name));
  const item = { name, triggers: triggers.length ? triggers : [name], steps };
  if (i >= 0) list[i] = item; else { if (list.length >= 30) throw new Error('full'); list.push(item); }
  await saveSkills(list);
}
export async function dropSkill(name) { await saveSkills(skillsList().filter(x => nrm(x.name) !== nrm(name))); }
const PRIORITIES = ['low', 'medium', 'high', 'critical'];
const nrm = s => String(s ?? '').toLowerCase().normalize('NFKC').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
const bare = s => nrm(s).replace(/^ال/, '');

function ymd(v, field) {
  const s = String(v ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || toISODate(parseISODate(s)) !== s) throw new ToolError(`${field} must be a real date as YYYY-MM-DD`);
  return s;
}
function hhmm(v, field) {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v).trim());
  if (!m || +m[1] > 23 || +m[2] > 59) throw new ToolError(`${field} must be 24-hour HH:MM`);
  return `${pad(+m[1])}:${m[2]}`;
}
function prio(v, field = 'priority') {
  if (v === undefined || v === null || v === '') return 'medium';
  if (!PRIORITIES.includes(v)) throw new ToolError(`${field} must be one of ${PRIORITIES.join(', ')}`);
  return v;
}
function intIn(v, lo, hi, field) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < lo || n > hi) throw new ToolError(`${field} must be between ${lo} and ${hi}`);
  return n;
}
function taskOrThrow(ref) {
  const t = findTask(idOf('t', ref));
  if (!t) throw new ToolError(`No task with id "${ref}". Use the ids from app_state or list_tasks.`);
  return t;
}
function tasksOrThrow(refs) {
  if (!Array.isArray(refs) || !refs.length) throw new ToolError('task_ids is empty');
  return [...new Set(refs)].map(taskOrThrow);
}
function subjectOrThrow(v, field = 'subject') {
  const list = store.categories || [];
  const byRef = list.find(c => c.id === idOf('s', v));
  if (byRef) return byRef;
  const q = bare(v);
  const hit = q && (list.find(c => bare(c.name) === q) || list.find(c => { const n = bare(c.name); return n.startsWith(q) || q.startsWith(n); }));
  if (!hit) throw new ToolError(`No subject "${v}" (${field}). Subjects: ${list.map(c => `${refOf('s', c.id)} ${c.name}`).join(', ') || 'none'}.`);
  return hit;
}
function examOrThrow(ref) {
  const e = (store.exams || []).find(x => x.id === idOf('e', ref));
  if (!e) throw new ToolError(`No exam with id "${ref}".`);
  return e;
}

function openTab(tab) {
  if (tab === 'settings') { $('user-avatar-btn')?.click(); setTimeout(() => $('settings-btn')?.click(), 60); }
  else if (tab === 'guide') $('guide-btn')?.click();
  else document.querySelector(`.tab-btn[data-tab="${tab}"]`)?.click();
}
const currentTheme = () => document.documentElement.dataset.theme || localStorage.getItem('wq_theme') || 'eclipse';
const applyTheme = id => document.querySelector(`.theme-option[data-theme="${id}"]`)?.click();
const THEMES = ['eclipse', 'swamp', 'aurora', 'academia', 'abyss', 'apothecary', 'cyberpunk', 'mono', 'ember', 'ocean', 'rose', 'matrix'];
const PAGES = ['schedule', 'study', 'stats', 'weekly', 'partner', 'settings', 'guide'];

const TOOLS = {
  list_tasks(a) {
    let list = (store.tasks || []).slice();
    if (a.from_date) { const f = ymd(a.from_date, 'from_date'); list = list.filter(t => toISODate(t.dateKey) >= f); }
    if (a.to_date) { const f = ymd(a.to_date, 'to_date'); list = list.filter(t => toISODate(t.dateKey) <= f); }
    if (a.status === 'pending') list = list.filter(t => !t.done);
    else if (a.status === 'done') list = list.filter(t => t.done);
    if (a.search) {
      const words = nrm(a.search).split(' ').map(w => w.replace(/^ال/, '')).filter(Boolean);
      list = list.filter(t => { const h = nrm(`${t.name} ${t.notes || ''} ${subjectName(t.categoryId)}`); return words.every(w => h.includes(w)); });
    }
    list.sort(byDateTime);
    if (!list.length) return 'No tasks match.';
    return `${list.length} task(s)${list.length > 60 ? ', showing the first 60' : ''}:\n${list.slice(0, 60).map(taskRow).join('\n')}`;
  },

  async create_tasks(a, undo) {
    const items = Array.isArray(a.tasks) ? a.tasks : [];
    if (!items.length || items.length > 40) throw new ToolError('tasks must have 1 to 40 items');
    // Check everything first so a mistake adds nothing
    const ready = items.map((x, i) => {
      const at = `tasks[${i}]`;
      const name = String(x?.title ?? '').trim().slice(0, 120);
      if (!name) throw new ToolError(`${at}.title is empty`);
      const startTime = hhmm(x.start_time, `${at}.start_time`) || null;
      const endTime = hhmm(x.end_time, `${at}.end_time`) || null;
      if (endTime && !startTime) throw new ToolError(`${at}: end_time needs a start_time`);
      return {
        name, dateKey: ymd(x.date, `${at}.date`), startTime, endTime, priority: prio(x.priority, `${at}.priority`),
        categoryId: x.subject ? subjectOrThrow(x.subject, `${at}.subject`).id : null,
        notes: x.notes ? String(x.notes).slice(0, 4000) : null,
      };
    });
    const made = [];
    for (const f of ready) {
      const id = await store.api.createTask(f);
      undo.push(() => store.api.deleteTask(id));
      made.push(findTask(id) || { id, ...f });
    }
    return `Added ${made.length} task(s):\n${made.map(taskRow).join('\n')}`;
  },

  async update_task(a, undo) {
    const t = taskOrThrow(a.task_id);
    const patch = {};
    if (a.title !== undefined) { const n = String(a.title).trim().slice(0, 120); if (!n) throw new ToolError('title is empty'); patch.name = n; }
    if (a.date !== undefined) patch.dateKey = ymd(a.date, 'date');
    if (a.start_time !== undefined) patch.startTime = hhmm(a.start_time, 'start_time');
    if (a.end_time !== undefined) patch.endTime = hhmm(a.end_time, 'end_time');
    if (patch.startTime === null && a.end_time === undefined) patch.endTime = null;   // no start, no end
    if (a.priority !== undefined) patch.priority = prio(a.priority);
    if (a.subject !== undefined) patch.categoryId = a.subject === '' || a.subject === null ? null : subjectOrThrow(a.subject).id;
    if (a.notes !== undefined) patch.notes = String(a.notes ?? '').slice(0, 4000) || null;
    if (!Object.keys(patch).length) throw new ToolError('Nothing to change');
    const after = { ...t, ...patch };
    if (after.endTime && !after.startTime) throw new ToolError('end_time needs a start_time');
    const old = {};
    for (const k of Object.keys(patch)) old[k] = k === 'dateKey' ? toISODate(t.dateKey) : (t[k] ?? null);
    await store.api.updateTask(t.id, patch);
    undo.push(() => store.api.updateTask(t.id, old));
    return 'Updated: ' + taskRow(findTask(t.id) || after);
  },

  async set_task_status(a, undo) {
    const done = !!a.done;
    const changed = [], already = [];
    for (const t of tasksOrThrow(a.task_ids)) {
      if (!!t.done === done) { already.push(t); continue; }
      await store.api.toggleTask(t);
      changed.push(t);
      undo.push(async () => { const cur = findTask(t.id); if (cur && !!cur.done === done) await store.api.toggleTask(cur); });
    }
    const name = t => `${refOf('t', t.id)} ${t.name}`;
    return [
      changed.length ? `Marked ${done ? 'done' : 'not done'}: ${changed.map(name).join(', ')}` : '',
      already.length ? `Already ${done ? 'done' : 'not done'}: ${already.map(name).join(', ')}` : '',
      `Total XP now ${store.profile?.totalXP || 0}.`,
    ].filter(Boolean).join('\n');
  },

  async delete_tasks(a, undo) {
    const list = tasksOrThrow(a.task_ids);
    let files = 0;
    for (const t of list) {
      const ref = refOf('t', t.id);
      const snap = {
        name: t.name, dateKey: toISODate(t.dateKey), startTime: t.startTime || null, endTime: t.endTime || null,
        priority: t.priority || 'medium', categoryId: t.categoryId || null, notes: t.notes || null,
      };
      const links = (t.attachments || []).filter(x => x.kind === 'link');
      files += (t.attachments || []).length - links.length;
      const wasDone = !!t.done;
      await store.api.deleteTask(t.id);
      undo.push(async () => {
        const id = await store.api.createTask(snap);
        if (links.length) await store.api.updateTask(id, { attachments: links });
        const nt = findTask(id);
        if (wasDone && nt) await store.api.toggleTask(nt);
        repoint(ref, 't', id);
      });
    }
    return `Deleted ${list.length} task(s): ${list.map(t => t.name).join(', ')}.${files ? ` ${files} uploaded file(s) were deleted with them.` : ''}`;
  },

  async add_link(a, undo) {
    const t = taskOrThrow(a.task_id);
    let url = String(a.url ?? '').trim();
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    let u;
    try { u = new URL(url); } catch (e) { throw new ToolError('Not a valid link'); }
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) throw new ToolError('Not a valid http(s) link');
    const old = t.attachments || [];
    const name = String(a.name ?? '').trim().slice(0, 80) || u.hostname.replace(/^www\./, '');
    const item = { id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind: 'link', url: u.href, name };
    await store.api.updateTask(t.id, { attachments: [...old, item] });
    undo.push(() => store.api.updateTask(t.id, { attachments: old }));
    return `Link "${name}" added to ${refOf('t', t.id)} ${t.name}.`;
  },

  async manage_subject(a, undo) {
    if (a.action === 'add') {
      const name = String(a.name ?? '').trim().slice(0, 40);
      if (!name) throw new ToolError('name is empty');
      const same = (store.categories || []).find(c => bare(c.name) === bare(name));
      if (same) throw new ToolError(`That subject already exists: ${refOf('s', same.id)} ${same.name}`);
      const id = await store.api.addSubject(name);
      undo.push(() => store.api.deleteSubject(id));
      return `Added subject ${refOf('s', id)} ${name}.`;
    }
    const s = subjectOrThrow(a.subject_id ?? a.name, 'subject_id');
    if (a.action === 'rename') {
      const name = String(a.new_name ?? '').trim().slice(0, 40);
      if (!name) throw new ToolError('new_name is empty');
      const old = s.name;
      await store.api.updateSubject(s.id, { name });
      undo.push(() => store.api.updateSubject(s.id, { name: old }));
      return `Renamed "${old}" to "${name}".`;
    }
    if (a.action === 'delete') {
      const ref = refOf('s', s.id), name = s.name;
      const linked = (store.tasks || []).filter(t => t.categoryId === s.id).map(t => t.id);
      await store.api.deleteSubject(s.id);
      undo.push(async () => {
        const id = await store.api.addSubject(name);
        for (const tid of linked) if (findTask(tid)) await store.api.updateTask(tid, { categoryId: id });
        repoint(ref, 's', id);
      });
      return `Deleted subject ${name}.${linked.length ? ` ${linked.length} task(s) no longer have a subject.` : ''}`;
    }
    throw new ToolError('action must be add, rename or delete');
  },

  async study_timer(a) {
    const S = store.study;
    if (!S) throw new ToolError('The timer isn\'t ready yet');
    const st = S.state();
    const focus = st.mode === 'focus';
    switch (a.action) {
      case 'start': {
        if (focus && st.status === 'running') throw new ToolError(`A focus session is already running (${timerText()}). Finish or stop it first.`);
        const task = a.task_id ? taskOrThrow(a.task_id) : null;
        const subj = !task && a.subject ? subjectOrThrow(a.subject) : null;
        if (focus && st.status === 'paused') {
          if (!task && !subj) { S.start(); return 'Resumed: ' + timerText(); }
          await S.finish();          // log what was done before switching
        }
        if (task) S.start(task); else S.start(null, subj?.id || '');
        return 'Started: ' + timerText();
      }
      case 'pause':
        if (!S.pause()) throw new ToolError('Nothing is running');
        return 'Paused: ' + timerText();
      case 'resume':
        if (st.status !== 'paused') throw new ToolError(`The timer isn't paused (${timerText()})`);
        if (focus) S.start(); else await S.breakNow(st.mode === 'long');
        return 'Resumed: ' + timerText();
      case 'finish': {
        const n = await S.finish();
        if (n === false) throw new ToolError('No focus session is running');
        return `Finished and logged ${n} min. Timer now: ${timerText()}`;
      }
      case 'stop':
        if (!S.stop()) throw new ToolError('The timer is already stopped');
        return 'Stopped without logging.';
      case 'short_break':
      case 'long_break': {
        const r = await S.breakNow(a.action === 'long_break');
        return `Break started (${r.min} min).${r.saved ? ` Logged ${r.saved} min of focus first.` : ''}`;
      }
      default:
        throw new ToolError('Unknown action');
    }
  },

  async log_study(a) {
    const min = Math.round(intIn(a.minutes, 1, 720, 'minutes'));
    const s = a.subject ? subjectOrThrow(a.subject) : null;
    await store.study.log(min, s?.id || '');
    return `Logged ${min} min${s ? ` of ${s.name}` : ''} for today.`;
  },

  async manage_exam(a, undo) {
    if (a.action === 'add') {
      const s = a.subject ? subjectOrThrow(a.subject) : null;
      const title = String(a.title ?? '').trim().slice(0, 80) || s?.name || '';
      if (!title) throw new ToolError('title is empty');
      const payload = { title, date: ymd(a.date, 'date'), subjectId: s?.id || null, time: hhmm(a.time, 'time') || null, notes: null };
      const id = await store.study.addExam(payload);
      undo.push(() => store.study.deleteExam(id));
      return `Added exam ${refOf('e', id)} "${title}" on ${payload.date}${payload.time ? ' ' + payload.time : ''} (in ${daysUntil(payload.date)} day(s)).`;
    }
    if (a.action === 'delete') {
      const e = examOrThrow(a.exam_id);
      const ref = refOf('e', e.id);
      const snap = { title: e.title || '', date: e.date, subjectId: e.subjectId || null, time: e.time || null, notes: e.notes || null };
      await store.study.deleteExam(e.id);
      undo.push(async () => { repoint(ref, 'e', await store.study.addExam(snap)); });
      return `Deleted exam "${examTitle(e)}".`;
    }
    throw new ToolError('action must be add or delete');
  },

  study_stats(a) {
    const days = Math.round(intIn(a.days ?? 7, 1, 120, 'days'));
    const to = todayISO(), from = addDays(to, -(days - 1));
    const bySubject = {}, byDay = {};
    let total = 0;
    for (const s of store.sessions || []) {
      if (s.kind === 'break' || s.dateKey < from || s.dateKey > to) continue;
      const m = Number(s.minutes) || 0;
      total += m;
      const k = s.subjectId && subjectName(s.subjectId) ? subjectLabel(s.subjectId) : 'no subject';
      bySubject[k] = (bySubject[k] || 0) + m;
      byDay[s.dateKey] = (byDay[s.dateKey] || 0) + m;
    }
    return JSON.stringify({
      from, to, total_minutes: total, average_per_day: Math.round(total / days), daily_goal_hours: settings.pomodoro.dailyGoalHours,
      per_subject: Object.entries(bySubject).sort((x, y) => y[1] - x[1]).map(([subject, minutes]) => ({ subject, minutes })),
      per_day: Object.fromEntries(Object.entries(byDay).sort()),
    });
  },

  async update_settings(a, undo) {
    const before = JSON.parse(JSON.stringify(settings));
    const next = JSON.parse(JSON.stringify(settings));
    const done = [];
    if (a.focus_minutes !== undefined) { next.pomodoro.focus = Math.round(intIn(a.focus_minutes, 1, 180, 'focus_minutes')); done.push(`focus ${next.pomodoro.focus} min`); }
    if (a.short_break_minutes !== undefined) { next.pomodoro.shortBreak = Math.round(intIn(a.short_break_minutes, 1, 60, 'short_break_minutes')); done.push(`short break ${next.pomodoro.shortBreak} min`); }
    if (a.long_break_minutes !== undefined) { next.pomodoro.longBreak = Math.round(intIn(a.long_break_minutes, 1, 120, 'long_break_minutes')); done.push(`long break ${next.pomodoro.longBreak} min`); }
    if (a.daily_goal_hours !== undefined) { next.pomodoro.dailyGoalHours = Math.round(intIn(a.daily_goal_hours, 0, 16, 'daily_goal_hours') * 10) / 10; done.push(`daily goal ${next.pomodoro.dailyGoalHours} h`); }
    if (a.week_start !== undefined) {
      const v = { saturday: 6, sunday: 0, monday: 1 }[a.week_start];
      if (v === undefined) throw new ToolError('week_start must be saturday, sunday or monday');
      next.weekStart = v; done.push(`week starts on ${a.week_start}`);
    }
    if (a.default_view !== undefined) {
      if (!['table', 'week', 'timetable'].includes(a.default_view)) throw new ToolError('default_view must be table, week or timetable');
      next.defaultView = a.default_view; done.push(`default view ${a.default_view}`);
    }
    if (a.theme !== undefined && !THEMES.includes(a.theme)) throw new ToolError(`theme must be one of ${THEMES.join(', ')}`);
    if (a.language !== undefined && !['ar', 'en'].includes(a.language)) throw new ToolError('language must be ar or en');
    if (done.length) {
      await saveSettings(next);
      undo.push(() => saveSettings({ ...before, language: settings.language }));
    }
    if (a.theme !== undefined && a.theme !== currentTheme()) {
      const old = currentTheme();
      applyTheme(a.theme);
      undo.push(() => applyTheme(old));
      done.push(`theme ${a.theme}`);
    }
    if (a.language !== undefined && a.language !== getLang()) {
      const old = getLang();
      $('lang-btn')?.click();
      undo.push(() => { if (getLang() !== old) $('lang-btn')?.click(); });
      done.push(`language ${a.language}`);
    }
    return done.length ? 'Saved: ' + done.join(', ') + '.' : 'Nothing changed (already set that way).';
  },

  async manage_skill(a, undo) {
    const list = skillsList();
    const before = JSON.parse(JSON.stringify(list));
    const key = nrm(a.name || '');
    const i = list.findIndex(k => nrm(k.name) === key || (a.skill_id && `k${list.indexOf(k) + 1}` === String(a.skill_id).toLowerCase()));
    let msg;
    if (a.action === 'delete') {
      if (i < 0) throw new ToolError('No saved command with that name.');
      msg = `Deleted the saved command "${list[i].name}".`;
      list.splice(i, 1);
    } else if (a.action === 'save') {
      const name = String(a.name || '').trim().slice(0, 60);
      const triggers = (Array.isArray(a.triggers) ? a.triggers : [a.triggers]).map(t => String(t || '').trim().slice(0, 80)).filter(Boolean).slice(0, 6);
      const steps = String(a.instructions || '').trim().slice(0, 1500);
      if (!name || !triggers.length || !steps) throw new ToolError('save needs name, triggers and instructions.');
      const k = { name, triggers, steps };
      if (i >= 0) { list[i] = k; msg = `Updated the saved command "${name}".`; }
      else {
        if (list.length >= 30) throw new ToolError('There are already 30 saved commands; delete one first.');
        list.push(k); msg = `Saved the command "${name}".`;
      }
    } else throw new ToolError('action must be save or delete');
    await saveSkills(list);
    undo.push(() => saveSkills(before));
    return msg;
  },

  async set_my_name(a, undo) {
    const name = String(a.name || '').replace(/[<>]/g, '').trim().slice(0, 30);
    const before = settings.assistant?.name || '';
    const next = JSON.parse(JSON.stringify(settings));
    next.assistant.name = name;
    await saveSettings(next);
    document.dispatchEvent(new CustomEvent('wq:ai-name'));
    undo.push(async () => { const n = JSON.parse(JSON.stringify(settings)); n.assistant.name = before; await saveSettings(n); document.dispatchEvent(new CustomEvent('wq:ai-name')); });
    return name ? `Your name is now "${name}". It shows at the top of the chat.` : 'Removed your name.';
  },

  async remember(a, undo) {
    const list = memList();
    const before = JSON.parse(JSON.stringify(list));
    const idx = a.memory_id ? Number(String(a.memory_id).replace(/\D/g, '')) - 1 : -1;
    let msg;
    if (a.action === 'forget') {
      let i = idx >= 0 && idx < list.length ? idx : list.findIndex(m => nrm(m.text).includes(nrm(a.text || '')) && a.text);
      if (i < 0) throw new ToolError('Nothing like that is in memory.');
      msg = `Forgot: ${list[i].text}`;
      list.splice(i, 1);
    } else if (a.action === 'save') {
      const text = String(a.text || '').trim().slice(0, 300);
      if (!text) throw new ToolError('save needs text');
      const item = { text, at: new Date().toLocaleDateString('en-CA') };
      if (idx >= 0 && idx < list.length) { list[idx] = item; msg = `Updated memory: ${text}`; }
      else {
        if (list.some(m => nrm(m.text) === nrm(text))) return 'Already in memory.';
        if (list.length >= 80) list.shift();          // keep the newest 80
        list.push(item); msg = `Remembered: ${text}`;
      }
    } else throw new ToolError('action must be save or forget');
    await saveMem(list);
    undo.push(() => saveMem(before));
    return msg;
  },

  async make_pdf(a) {
    const content = String(a.content || '').trim();
    if (content.length < 20) throw new ToolError('content is empty: write the full document text in content.');
    let f;
    try { f = await makePdf({ title: String(a.title || 'Document').slice(0, 120), filename: a.filename, content: content.slice(0, 200000), dir: a.direction }); }
    catch (e) { console.error('pdf', e); throw new ToolError('Could not build the PDF in the browser (' + (e?.message || e) + '). Tell the user, and offer the text in the chat instead.'); }
    made.push(f);
    downloadUrl(f.url, f.name);
    return `PDF made and downloaded: ${f.name} (${f.pages} pages). A download button is shown under your reply. Don't paste the PDF text in the chat; just say in a line or two what's in it.`;
  },

  open_page(a) {
    if (a.task_id) { const t = taskOrThrow(a.task_id); store.api.openEditTask(t); return `Opened the task ${t.name}.`; }
    if (a.date) { const d = ymd(a.date, 'date'); store.api.showDay(d); return `Showing ${d} in the schedule.`; }
    if (!PAGES.includes(a.page)) throw new ToolError(`page must be one of ${PAGES.join(', ')}`);
    openTab(a.page);
    return `Opened ${a.page}.`;
  },
};

async function runTool(block, undo) {
  let content, isError = false;
  try {
    const fn = TOOLS[block.name];
    if (!fn) throw new ToolError(`Unknown tool ${block.name}`);
    const out = await fn(block.input && typeof block.input === 'object' ? block.input : {}, undo);
    content = typeof out === 'string' ? out : JSON.stringify(out);
  } catch (e) {
    isError = true;
    content = e instanceof ToolError ? e.message : `Failed: ${e?.message || e}`;
    if (!(e instanceof ToolError)) console.error('assistant tool', block.name, e);
  }
  return isError
    ? { type: 'tool_result', tool_use_id: block.id, content: content.slice(0, 30000) || 'Error', is_error: true }
    : { type: 'tool_result', tool_use_id: block.id, content: content.slice(0, 30000) || 'OK' };
}

// ══════════════════════════════════════════════════════
//  REPLY FORMATTING: a small, safe subset of Markdown
// ══════════════════════════════════════════════════════
function inline(s) {
  return s
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(])[*_](?![\s*_])(.+?)[*_](?=$|[\s).,!?،؟:;])/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}

export function md(src) {
  const out = [];
  let list = null;                     // 'ul' | 'ol'
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of esc(src).split('\n')) {
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(raw);
    const num = !bullet && /^\s*\d+[.)]\s+(.*)$/.exec(raw);
    if (bullet || num) {
      const kind = bullet ? 'ul' : 'ol';
      if (list !== kind) { close(); out.push(`<${kind}>`); list = kind; }
      out.push(`<li>${inline((bullet || num)[1])}</li>`);
      continue;
    }
    close();
    const head = /^#{1,6}\s+(.*)$/.exec(raw);
    out.push((head ? `<b>${inline(head[1])}</b>` : inline(raw)) + '<br>');
  }
  close();
  return out.join('').replace(/(<br>)+(<(?:ul|ol)>)/g, '$2').replace(/(<br>){3,}/g, '<br><br>').replace(/(<br>)+$/, '');
}
