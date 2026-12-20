// Assistant extras: chat history (kept on this device) and voice (speak to it / hear its replies).

// ══════════════════════ HISTORY ══════════════════════
const MAX_CHATS = 40;
const key = uid => `wq_ai_chats_${uid || 'guest'}`;

export function loadChats(uid) {
  try { const a = JSON.parse(localStorage.getItem(key(uid)) || '[]'); return Array.isArray(a) ? a : []; }
  catch (e) { return []; }
}
function storeChats(uid, list) {
  let l = list.slice(0, MAX_CHATS);
  for (;;) {                                   // drop the oldest chats if the browser storage is full
    try { localStorage.setItem(key(uid), JSON.stringify(l)); return true; }
    catch (e) { if (l.length <= 1) return false; l = l.slice(0, -1); }
  }
}

/** Keep only what's needed to show a chat again and to let the AI continue it. */
function slimState(state) {
  if (!state) return null;
  const convo = (state.convo || []).map(m => ({
    role: m.role,
    content: (m.content || []).map(b => {
      if (b.type === 'image') return { type: 'text', text: '[an image the user sent earlier]' };
      if (b.type === 'text' && /^<app_state>/.test(b.text || '')) return null;                // stale; a fresh one is sent
      if (b.type === 'text' && /^<file /.test(b.text || '') && b.text.length > 6000)
        return { type: 'text', text: b.text.slice(0, 6000) + '\n…[rest of the file not kept in history]</file>' };
      if (b.type === 'tool_result' && typeof b.content === 'string' && b.content.length > 3000) return { ...b, content: b.content.slice(0, 3000) + '…' };
      if (b.type === 'tool_use' && b.name === 'make_pdf' && b.input?.content?.length > 1500) return { ...b, input: { ...b.input, content: b.input.content.slice(0, 1200) + '\n…' } };
      return b;
    }).filter(Boolean),
  })).filter(m => m.content.length);
  return { ...state, convo };
}

/** Saves (or updates) a chat. html = the messages as shown, without buttons. */
export function saveChat(uid, chat) {
  const list = loadChats(uid).filter(c => c.id !== chat.id);
  list.unshift({ ...chat, state: slimState(chat.state), at: Date.now() });
  return storeChats(uid, list);
}
export function deleteChat(uid, id) { storeChats(uid, loadChats(uid).filter(c => c.id !== id)); }

/** The visible messages, cleaned for saving (no buttons, no typing dots, no download links that won't work later). */
export function snapshotHtml(box) {
  const c = box.cloneNode(true);
  c.querySelectorAll('.ai-actions, .ai-dots, .ai-speak').forEach(e => e.remove());
  c.querySelectorAll('a.ai-pdf-link').forEach(a => { const s = document.createElement('span'); s.className = 'ai-pdf-old'; s.textContent = '📄 ' + a.textContent.replace(/^⬇️\s*/, ''); a.replaceWith(s); });
  c.querySelectorAll('.ai-msg').forEach(m => { if (!m.textContent.trim() && !m.querySelector('img')) m.remove(); });
  return c.innerHTML;
}

// ══════════════════════ VOICE ══════════════════════
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = !!SR;
export const canSpeak = 'speechSynthesis' in window;

let rec = null, keepOn = false;
/** Listens until stopListening() is called (restarts itself if the browser stops on silence).
 *  lang: 'ar' | 'en'. onText(textSoFar). onEnd(finalText) when you stop. */
export function listen(lang, { onText, onEnd, onError }) {
  if (!SR) { onError?.('unsupported'); return () => {}; }
  stopListening();
  keepOn = true;
  let done = '';                                   // text from earlier rounds (after a silence restart)
  const start = () => {
    const r = new SR();
    rec = r;
    r.lang = lang === 'ar' ? 'ar-EG' : 'en-US';
    r.interimResults = true;
    r.continuous = true;
    r.maxAlternatives = 1;
    let finals = '';
    r.onresult = e => {
      let interim = '';
      finals = '';
      for (let i = 0; i < e.results.length; i++) {
        const x = e.results[i];
        if (x.isFinal) finals += x[0].transcript + ' '; else interim += x[0].transcript;
      }
      onText?.((done + ' ' + finals + interim).replace(/\s+/g, ' ').trim());
    };
    r.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') { keepOn = false; onError?.(e.error); }
    };
    r.onend = () => {
      done = (done + ' ' + finals).replace(/\s+/g, ' ').trim();
      if (keepOn) { try { start(); return; } catch (x) { keepOn = false; } }
      rec = null;
      onEnd?.(done);
    };
    try { r.start(); } catch (x) { keepOn = false; rec = null; onError?.('start'); }
  };
  start();
  return stopListening;
}
export function stopListening() { keepOn = false; try { rec?.stop(); } catch (e) {} }
export const isListening = () => !!rec;

// Speaking: Arabic parts in an Arabic voice, English parts in an English voice
function voices() { return canSpeak ? speechSynthesis.getVoices() : []; }
if (canSpeak) speechSynthesis.onvoiceschanged = () => {};
function pickVoice(lang) {
  const v = voices();
  const prefs = lang === 'ar' ? ['ar-EG', 'ar-SA', 'ar'] : ['en-US', 'en-GB', 'en'];
  for (const p of prefs) {
    const list = v.filter(x => x.lang?.toLowerCase().startsWith(p.toLowerCase()));
    const good = list.find(x => /natural|online|google|neural/i.test(x.name)) || list[0];
    if (good) return good;
  }
  return null;
}
function toPlain(htmlOrText) {
  const d = document.createElement('div');
  d.innerHTML = htmlOrText;
  d.querySelectorAll('.katex-mathml, .ai-actions, .ai-speak, .ai-msg-files').forEach(e => e.remove());
  return (d.textContent || '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ')     // no emoji read out
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[*_#`>|]/g, ' ').replace(/\s+/g, ' ').trim();
}
/** Splits text into runs of Arabic and non-Arabic so each run gets the right voice. */
function runs(text) {
  const out = [];
  const re = /([\u0600-\u06FF][\u0600-\u06FF\s\d.,،؟!?:%\-()]*)|([^\u0600-\u06FF]+)/g;
  let m;
  while ((m = re.exec(text))) {
    const s = m[0].trim(); if (!/[\p{L}\p{N}]/u.test(s)) continue;
    const lang = m[1] ? 'ar' : 'en';
    if (out.length && out[out.length - 1].lang === lang) out[out.length - 1].text += ' ' + s;
    else out.push({ lang, text: s });
  }
  return out;
}
let speakingEl = null;
export function speak(htmlOrText, { onEnd, el } = {}) {
  if (!canSpeak) return;
  stopSpeaking();
  const text = toPlain(htmlOrText).slice(0, 4000);
  const parts = runs(text);
  if (!parts.length) return;
  speakingEl = el || null;
  speakingEl?.classList.add('is-speaking');
  parts.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p.text);
    u.lang = p.lang === 'ar' ? 'ar-EG' : 'en-US';
    const v = pickVoice(p.lang); if (v) u.voice = v;
    u.rate = p.lang === 'ar' ? 1 : 1.02;
    if (i === parts.length - 1) u.onend = u.onerror = () => { speakingEl?.classList.remove('is-speaking'); speakingEl = null; onEnd?.(); };
    speechSynthesis.speak(u);
  });
}
export function stopSpeaking() {
  if (!canSpeak) return;
  speechSynthesis.cancel();
  speakingEl?.classList.remove('is-speaking'); speakingEl = null;
}
export const isSpeaking = () => canSpeak && speechSynthesis.speaking;
