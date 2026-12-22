// Assistant extras: chat history, kept on this device.

// ══════════════════════ HISTORY ══════════════════════
const MAX_CHATS = 40;
// The browser gives the whole site about 5 million characters. Chats take at most
// this many, so the timer and the settings always have room.
const MAX_STORED = 1_500_000;
const MAX_IMG = 60_000;                         // a saved picture bigger than this becomes a small 🖼️ mark
const key = uid => `wq_ai_chats_${uid || 'guest'}`;

export function loadChats(uid) {
  try { const a = JSON.parse(localStorage.getItem(key(uid)) || '[]'); return Array.isArray(a) ? a : []; }
  catch (e) { return []; }
}
const noImages = (html, max) => String(html || '').replace(/<img\b[^>]*>/g, tag => (tag.length > max ? '<span class="ai-msg-file">🖼️</span>' : tag));
function storeChats(uid, list) {
  let l = list.slice(0, MAX_CHATS).map(c => ({ ...c, html: noImages(c.html, MAX_IMG) }));
  let text = JSON.stringify(l);
  // Too big: drop the pictures of the oldest chats first, then the oldest chats themselves
  for (let i = l.length - 1; i > 0 && text.length > MAX_STORED; i--) { l[i] = { ...l[i], html: noImages(l[i].html, 0) }; text = JSON.stringify(l); }
  while (l.length > 1 && text.length > MAX_STORED) { l = l.slice(0, -1); text = JSON.stringify(l); }
  for (;;) {                                   // the browser itself may still say "full"
    try { localStorage.setItem(key(uid), text); return true; }
    catch (e) { if (l.length <= 1) return false; l = l.slice(0, -1); text = JSON.stringify(l); }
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
  const old = loadChats(uid);
  const same = old.find(c => c.id === chat.id);
  const next = { ...chat, state: slimState(chat.state) };
  // Only looked at, not changed: keep its place and its date in the list
  if (same && same.html === noImages(next.html, MAX_IMG)) return true;
  return storeChats(uid, [{ ...next, at: Date.now() }, ...old.filter(c => c.id !== chat.id)]);
}
export function deleteChat(uid, id) { storeChats(uid, loadChats(uid).filter(c => c.id !== id)); }

/** The visible messages, cleaned for saving (no buttons, no typing dots, no download links that won't work later). */
export function snapshotHtml(box) {
  const c = box.cloneNode(true);
  c.querySelectorAll('.ai-actions, .ai-dots').forEach(e => e.remove());
  c.querySelectorAll('.ai-math[data-tex]').forEach(e => { e.textContent = e.dataset.tex; delete e.dataset.tex; });       // keep the short LaTeX, not its drawing
  c.querySelectorAll('a.ai-pdf-link').forEach(a => { const s = document.createElement('span'); s.className = 'ai-pdf-old'; s.textContent = '📄 ' + a.textContent.replace(/^⬇️\s*/, ''); a.replaceWith(s); });
  c.querySelectorAll('.ai-msg').forEach(m => { if (!m.textContent.trim() && !m.querySelector('img')) m.remove(); });
  return c.innerHTML;
}
